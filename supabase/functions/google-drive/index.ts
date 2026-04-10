import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[GOOGLE-DRIVE] ${step}${detailsStr}`);
};

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size: string;
  webViewLink: string;
  webContentLink: string;
  createdTime: string;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedToken && Date.now() / 1000 < cachedToken.expiresAt - 60) {
    logStep("Using cached Google OAuth token");
    return cachedToken.token;
  }

  const clientId = Deno.env.get("GOOGLE_CLIENT_ID")?.trim();
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")?.trim();
  const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN")?.trim();

  if (clientId && clientSecret && refreshToken) {
    logStep("Refreshing Google OAuth access token");

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      logStep("OAuth token refresh failed", { error });
      throw new Error("Failed to refresh Google OAuth access token");
    }

    const data = await response.json();
    cachedToken = {
      token: data.access_token,
      expiresAt: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
    };
    logStep("Google OAuth token obtained successfully");
    return cachedToken.token;
  }

  throw new Error("Google OAuth credentials not configured");
}

// ── Google Drive helpers ──────────────────────────────────────────────

async function createUserFolder(accessToken: string, userId: string): Promise<string> {
  const rootFolderId = Deno.env.get("GOOGLE_DRIVE_ROOT_FOLDER_ID")?.trim();
  if (!rootFolderId) {
    throw new Error("GOOGLE_DRIVE_ROOT_FOLDER_ID not configured");
  }

  logStep("Checking for user folder", { userId, rootFolderId });
  
  const searchResponse = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=name='user_${userId}' and mimeType='application/vnd.google-apps.folder' and '${rootFolderId}' in parents and trashed=false`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  const searchData = await searchResponse.json();
  
  if (searchData.files && searchData.files.length > 0) {
    logStep("Found existing folder", { folderId: searchData.files[0].id });
    return searchData.files[0].id;
  }

  logStep("Creating new folder for user");
  const createResponse = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: `user_${userId}`,
      mimeType: "application/vnd.google-apps.folder",
      parents: [rootFolderId],
    }),
  });

  if (!createResponse.ok) {
    const error = await createResponse.text();
    logStep("Failed to create folder", { error });
    throw new Error("Failed to create user folder");
  }

  const folderData = await createResponse.json();
  logStep("Created folder", { folderId: folderData.id });
  return folderData.id;
}

async function uploadFileResumable(
  accessToken: string,
  folderId: string,
  fileName: string,
  fileStream: ReadableStream<Uint8Array>,
  fileSize: number,
  mimeType: string
): Promise<DriveFile> {
  logStep("Starting resumable upload", { fileName, mimeType, fileSize });

  const initRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,webViewLink,webContentLink,createdTime",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": mimeType,
        "X-Upload-Content-Length": String(fileSize),
      },
      body: JSON.stringify({ name: fileName, parents: [folderId] }),
    }
  );

  if (!initRes.ok) {
    const error = await initRes.text();
    logStep("Resumable init failed", { error });
    throw new Error("Failed to initiate upload to Google Drive");
  }

  const uploadUrl = initRes.headers.get("Location");
  if (!uploadUrl) throw new Error("No upload URL returned from Google Drive");

  const CHUNK_SIZE = 16 * 1024 * 1024;
  
  if (fileSize <= CHUNK_SIZE) {
    const uploadRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Length": String(fileSize), "Content-Type": mimeType },
      body: fileStream,
    });

    if (!uploadRes.ok) {
      const error = await uploadRes.text();
      logStep("Upload failed", { error });
      throw new Error("Failed to upload file to Google Drive");
    }

    const fileData = await uploadRes.json();
    await makeFileShareable(accessToken, fileData.id);
    logStep("File uploaded successfully", { fileId: fileData.id });
    return fileData;
  }

  logStep("Using chunked upload for large file", { fileSize, chunkSize: CHUNK_SIZE });
  
  const reader = fileStream.getReader();
  let offset = 0;
  let buffer = new Uint8Array(0);
  let fileData: any = null;

  while (offset < fileSize) {
    while (buffer.length < CHUNK_SIZE && offset + buffer.length < fileSize) {
      const { done, value } = await reader.read();
      if (done) break;
      const newBuffer = new Uint8Array(buffer.length + value.length);
      newBuffer.set(buffer);
      newBuffer.set(value, buffer.length);
      buffer = newBuffer;
    }

    const chunkEnd = Math.min(offset + buffer.length, fileSize);
    const chunk = buffer.slice(0, chunkEnd - offset);
    buffer = buffer.slice(chunkEnd - offset);

    const isLast = chunkEnd >= fileSize;
    logStep("Uploading chunk", { offset, chunkEnd, chunkSize: chunk.length, isLast });

    const chunkRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Length": String(chunk.length),
        "Content-Range": `bytes ${offset}-${chunkEnd - 1}/${fileSize}`,
        "Content-Type": mimeType,
      },
      body: chunk,
    });

    if (isLast) {
      if (!chunkRes.ok) {
        const error = await chunkRes.text();
        logStep("Final chunk upload failed", { error });
        throw new Error("Failed to upload file to Google Drive");
      }
      fileData = await chunkRes.json();
    } else {
      if (chunkRes.status !== 308 && !chunkRes.ok) {
        const error = await chunkRes.text();
        logStep("Chunk upload failed", { error, status: chunkRes.status });
        throw new Error("Failed to upload chunk to Google Drive");
      }
    }

    offset = chunkEnd;
  }

  reader.releaseLock();

  if (!fileData) throw new Error("Upload completed but no file data received");

  await makeFileShareable(accessToken, fileData.id);
  logStep("Large file uploaded successfully", { fileId: fileData.id });
  return fileData;
}

async function makeFileShareable(accessToken: string, fileId: string) {
  await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ role: "reader", type: "anyone" }),
  });
}

async function listUserFiles(accessToken: string, folderId: string): Promise<DriveFile[]> {
  logStep("Listing files in folder", { folderId });

  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files?q='${folderId}' in parents and trashed=false&fields=files(id,name,mimeType,size,webViewLink,webContentLink,createdTime)&orderBy=createdTime desc`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!response.ok) throw new Error("Failed to list files");

  const data = await response.json();
  logStep("Listed files", { count: data.files?.length || 0 });
  return data.files || [];
}

async function deleteFile(accessToken: string, fileId: string): Promise<void> {
  logStep("Deleting file", { fileId });

  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok && response.status !== 404) throw new Error("Failed to delete file");
  logStep("File deleted successfully");
}

async function getFileLink(accessToken: string, fileId: string): Promise<string> {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?fields=webContentLink,webViewLink`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!response.ok) throw new Error("Failed to get file link");

  const data = await response.json();
  return data.webContentLink || data.webViewLink;
}

// ── Main handler ──────────────────────────────────────────────────────

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    logStep("Function started", { method: req.method });

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    
    if (userError || !userData?.user) {
      logStep("Auth error", { error: userError?.message });
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;
    logStep("User authenticated", { userId });

    const accessToken = await getAccessToken();
    const folderId = await createUserFolder(accessToken, userId);

    const url = new URL(req.url);
    const action = url.searchParams.get("action");
    logStep("Processing action", { action });

    // LIST FILES
    if (req.method === "GET" && action === "list") {
      const files = await listUserFiles(accessToken, folderId);
      
      const filesWithLinks = await Promise.all(
        files.map(async (file) => {
          const shareLink = await getFileLink(accessToken, file.id);
          return {
            id: file.id,
            name: file.name,
            mimeType: file.mimeType,
            size: parseInt(file.size || "0"),
            shareLink,
            createdAt: file.createdTime,
          };
        })
      );

      return new Response(JSON.stringify({ files: filesWithLinks }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // UPLOAD FILE
    if (req.method === "POST" && action === "upload") {
      const contentType = req.headers.get("content-type") || "";
      
      // Support two upload modes:
      // 1. FormData (small files < 100MB via edge function body)
      // 2. JSON with resumable session request (large files - client handles chunks)
      
      if (contentType.includes("application/json")) {
        // Client-side chunked upload: initiate a resumable upload session and return the upload URL
        const body = await req.json();
        const { fileName, mimeType, fileSize } = body;
        
        if (!fileName || !fileSize) {
          return new Response(JSON.stringify({ error: "fileName and fileSize required" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        
        logStep("Initiating client-side resumable upload", { fileName, mimeType, fileSize });
        
        const initRes = await fetch(
          "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,webViewLink,webContentLink,createdTime",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json; charset=UTF-8",
              "X-Upload-Content-Type": mimeType || "application/octet-stream",
              "X-Upload-Content-Length": String(fileSize),
            },
            body: JSON.stringify({ name: fileName, parents: [folderId] }),
          }
        );

        if (!initRes.ok) {
          const error = await initRes.text();
          logStep("Resumable session init failed", { status: initRes.status, error });
          return new Response(JSON.stringify({ error: "Failed to initiate upload session", details: error }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const uploadUrl = initRes.headers.get("Location");
        if (!uploadUrl) {
          return new Response(JSON.stringify({ error: "No upload URL returned" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        logStep("Resumable session created for client", { uploadUrl: uploadUrl.substring(0, 80) });
        
        return new Response(
          JSON.stringify({ uploadUrl, folderId }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      } else {
        // Traditional FormData upload (small files)
        const formData = await req.formData();
        const file = formData.get("file") as File;
        
        if (!file) {
          return new Response(JSON.stringify({ error: "No file provided" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const driveFile = await uploadFileResumable(
          accessToken, folderId, file.name, file.stream(), file.size, file.type || "application/octet-stream"
        );
        const shareLink = await getFileLink(accessToken, driveFile.id);

        return new Response(
          JSON.stringify({
            success: true,
            file: {
              id: driveFile.id,
              name: driveFile.name,
              mimeType: driveFile.mimeType,
              size: parseInt(driveFile.size || "0"),
              shareLink,
              createdAt: driveFile.createdTime,
            },
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // FINALIZE CHUNKED UPLOAD (client calls after all chunks sent)
    if (req.method === "POST" && action === "finalize-upload") {
      const { fileId } = await req.json();
      if (!fileId) {
        return new Response(JSON.stringify({ error: "fileId required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Make file shareable and get link
      await makeFileShareable(accessToken, fileId);
      const shareLink = await getFileLink(accessToken, fileId);
      
      // Get file metadata
      const metaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,mimeType,size,createdTime`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      
      let fileData: any = { id: fileId };
      if (metaRes.ok) {
        fileData = await metaRes.json();
      }

      return new Response(
        JSON.stringify({
          success: true,
          file: {
            id: fileData.id,
            name: fileData.name || "Unknown",
            mimeType: fileData.mimeType || "application/octet-stream",
            size: parseInt(fileData.size || "0"),
            shareLink,
            createdAt: fileData.createdTime || new Date().toISOString(),
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // DELETE FILE
    if ((req.method === "DELETE" || req.method === "POST") && action === "delete") {
      let fileId: string | null = url.searchParams.get("fileId");
      
      if (!fileId) {
        try {
          const body = await req.json();
          fileId = body.fileId;
        } catch {
          // ignore parse errors
        }
      }
      
      if (!fileId) {
        return new Response(JSON.stringify({ error: "No file ID provided" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const verifyRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?fields=parents`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      
      if (verifyRes.ok) {
        const fileInfo = await verifyRes.json();
        if (!fileInfo.parents || !fileInfo.parents.includes(folderId)) {
          return new Response(JSON.stringify({ error: "File not found in your storage" }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      await deleteFile(accessToken, fileId);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET FILE LINK
    if (req.method === "GET" && action === "link") {
      const fileId = url.searchParams.get("fileId");
      
      if (!fileId) {
        return new Response(JSON.stringify({ error: "No file ID provided" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const shareLink = await getFileLink(accessToken, fileId);

      return new Response(JSON.stringify({ shareLink }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // STREAM FILE
    if (req.method === "GET" && action === "stream") {
      const fileId = url.searchParams.get("fileId");
      
      if (!fileId) {
        return new Response(JSON.stringify({ error: "No file ID provided" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      logStep("Streaming file", { fileId });

      const metaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?fields=mimeType,size,name`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );

      if (!metaRes.ok) {
        return new Response(JSON.stringify({ error: "File not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const meta = await metaRes.json();

      const fileRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );

      if (!fileRes.ok) {
        return new Response(JSON.stringify({ error: "Failed to stream file" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      logStep("Streaming file successfully", { fileId, mimeType: meta.mimeType });

      return new Response(fileRes.body, {
        headers: {
          ...corsHeaders,
          "Content-Type": meta.mimeType || "application/octet-stream",
          "Content-Length": meta.size || "",
          "Accept-Ranges": "bytes",
          "Content-Disposition": `inline; filename="${meta.name}"`,
        },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Internal error";
    logStep("ERROR", { message: errorMessage });
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

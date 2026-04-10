import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import {
  Play,
  Pause,
  Square,
  Upload,
  Shield,
  ShieldCheck,
  Loader2,
  Crown,
  Hand,
  Check,
  X,
  Music,
  Video,
  FolderOpen,
  MonitorPlay,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface MediaState {
  id: string;
  room_id: string;
  file_name: string | null;
  file_url: string | null;
  is_playing: boolean;
  current_time_seconds: number;
  updated_by: string | null;
  updated_at: string;
}

interface MediaPlayRequest {
  id: string;
  room_id: string;
  user_id: string;
  file_name: string;
  file_url: string;
  status: string;
  created_at: string;
}

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  shareLink: string;
  createdAt: string;
}

interface Props {
  roomId: string;
  isHost: boolean;
  mediaControlMode: string;
  profiles: Record<string, { user_id: string; display_name: string | null; email: string | null }>;
}

const RoomMediaPlayer = ({ roomId, isHost, mediaControlMode, profiles }: Props) => {
  const { user, session } = useAuth();
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mediaState, setMediaState] = useState<MediaState | null>(null);
  const [playRequests, setPlayRequests] = useState<MediaPlayRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [streamLoading, setStreamLoading] = useState(false);

  // Sync guard: when true, ignore native player events to prevent feedback loops
  const isSyncingRef = useRef(false);

  // Timeline state
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Guest media picker dialog
  const [showMyMedia, setShowMyMedia] = useState(false);
  const [myDriveFiles, setMyDriveFiles] = useState<DriveFile[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [uploadingToDrive, setUploadingToDrive] = useState(false);
  const driveFileInputRef = useRef<HTMLInputElement>(null);

  // Host media panel
  const [showHostPanel, setShowHostPanel] = useState(false);
  const [hostDriveFiles, setHostDriveFiles] = useState<DriveFile[]>([]);
  const [hostDriveLoading, setHostDriveLoading] = useState(false);

  // Confirm request dialog (for guests in host_only mode)
  const [confirmRequest, setConfirmRequest] = useState<{ name: string; url: string } | null>(null);

  // Host incoming request popup
  const [incomingRequest, setIncomingRequest] = useState<MediaPlayRequest | null>(null);

  const canControl = isHost || mediaControlMode === "open";
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastBroadcastRef = useRef<number>(0);
  const broadcastChannelRef = useRef<RealtimeChannel | null>(null);

  // ── Helper: get the active media element ──
  const getMediaElement = useCallback(() => {
    if (mediaState?.file_name?.match(/\.(mp4|webm|mov|avi|mkv)$/i)) return videoRef.current;
    return audioRef.current;
  }, [mediaState?.file_name]);

  const isVideoFile = mediaState?.file_name?.match(/\.(mp4|webm|mov|avi|mkv)$/i);

  // ── Helper: broadcast (host/controller only) ──
  const broadcast = useCallback(
    (type: string, payload: Record<string, any> = {}) => {
      if (!canControl) return; // Viewers NEVER broadcast
      broadcastChannelRef.current?.send({
        type: "broadcast",
        event: "media-sync",
        payload: { type, ...payload, timestamp: Date.now() },
      });
    },
    [canControl]
  );

  // ── Realtime Broadcast channel ──
  useEffect(() => {
    const channel = supabase.channel(`media-broadcast-${roomId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "media-sync" }, (payload) => {


        const msg = payload.payload as {
          type: "play" | "pause" | "seek" | "stop" | "load" | "heartbeat";
          currentTime?: number;
          fileName?: string;
          fileUrl?: string;
          timestamp?: number;
        };

        const el = getMediaElement();

        // Set syncing flag to suppress native event handlers
        isSyncingRef.current = true;

        switch (msg.type) {
          case "play":
            if (el && msg.currentTime !== undefined) {
              const age = (Date.now() - (msg.timestamp || Date.now())) / 1000;
              const target = msg.currentTime + age;
              if (Math.abs(el.currentTime - target) > 0.5) {
                el.currentTime = target;
              }
              if (el.paused) el.play().catch(() => {});
            }
            setMediaState((prev) =>
              prev ? { ...prev, is_playing: true, current_time_seconds: msg.currentTime ?? prev.current_time_seconds } : prev
            );
            break;
          case "heartbeat":
            if (el && msg.currentTime !== undefined) {
              const age = (Date.now() - (msg.timestamp || Date.now())) / 1000;
              const target = msg.currentTime + age;
              const drift = Math.abs(el.currentTime - target);
              // Smooth correction: only seek if drift > 0.5s
              if (drift > 3) {
                // Large drift: pause → seek → play
                el.pause();
                el.currentTime = target;
                el.play().catch(() => {});
              } else if (drift > 0.5) {
                // Small drift: smooth seek only (no pause/play stutter)
                el.currentTime = target;
              }
              // Ensure playing state matches
              if (el.paused) el.play().catch(() => {});
            }
            break;
          case "pause":
            if (el) {
              if (msg.currentTime !== undefined) el.currentTime = msg.currentTime;
              if (!el.paused) el.pause();
            }
            setMediaState((prev) =>
              prev ? { ...prev, is_playing: false, current_time_seconds: msg.currentTime ?? prev.current_time_seconds } : prev
            );
            break;
          case "seek":
            if (el && msg.currentTime !== undefined) {
              el.currentTime = msg.currentTime;
            }
            setMediaState((prev) =>
              prev ? { ...prev, current_time_seconds: msg.currentTime ?? prev.current_time_seconds } : prev
            );
            break;
          case "stop":
            stopPlayback();
            setMediaState((prev) =>
              prev ? { ...prev, is_playing: false, file_url: null, file_name: null, current_time_seconds: 0 } : prev
            );
            break;
          case "load":
            fetchMediaState();
            break;
        }

        // Reset syncing flag after a tick
        setTimeout(() => { isSyncingRef.current = false; }, 300);
      })
      .subscribe();

    broadcastChannelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      broadcastChannelRef.current = null;
    };
  }, [roomId, canControl]);

  // ── Fetch initial media state & postgres_changes fallback ──
  useEffect(() => {
    fetchMediaState();
    fetchPlayRequests();

    const mediaChannel = supabase
      .channel(`room-media-${roomId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "room_media_state", filter: `room_id=eq.${roomId}` },
        (payload) => {
          if (payload.eventType === "DELETE") {
            setMediaState(null);
            stopPlayback();
          } else {
            const newState = payload.new as MediaState;
            setMediaState(newState);
            // Sync from DB changes unless we made the change
            if (newState.updated_by !== user?.id) {
              syncPlayback(newState);
            }
          }
        }
      )
      .subscribe();

    const requestsChannel = supabase
      .channel(`media-requests-${roomId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "media_play_requests", filter: `room_id=eq.${roomId}` },
        (payload) => {
          if (payload.eventType === "INSERT" && isHost) {
            const newReq = payload.new as MediaPlayRequest;
            if (newReq.status === "pending") {
              setIncomingRequest(newReq);
            }
          }
          fetchPlayRequests();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(mediaChannel);
      supabase.removeChannel(requestsChannel);
    };
  }, [roomId, user?.id, isHost, canControl]);

  // ── Host heartbeat: broadcast current time every 1 second ──
  useEffect(() => {
    if (!isHost || !mediaState?.is_playing) {
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
      return;
    }

    heartbeatRef.current = setInterval(() => {
      const el = getMediaElement();
      if (!el || el.paused) return;
      const ct = el.currentTime;
      broadcast("heartbeat", { currentTime: ct });
      lastBroadcastRef.current = Date.now();
    }, 1000);

    // Persist to DB less frequently (every 5s) for late joiners
    const dbPersistInterval = setInterval(() => {
      const el = getMediaElement();
      if (!el || el.paused) return;
      supabase.from("room_media_state").update({
        current_time_seconds: el.currentTime,
        updated_by: user?.id,
        updated_at: new Date().toISOString(),
      }).eq("room_id", roomId).then(() => {});
    }, 5000);

    return () => {
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
      clearInterval(dbPersistInterval);
    };
  }, [isHost, mediaState?.is_playing, roomId, user?.id, getMediaElement, broadcast]);

  // ── Load stream when media state changes ──
  useEffect(() => {
    if (mediaState?.file_url && mediaState.is_playing) {
      loadStream(mediaState.file_url);
    } else if (!mediaState?.file_url) {
      if (streamUrl) URL.revokeObjectURL(streamUrl);
      setStreamUrl(null);
    }
  }, [mediaState?.file_url]);

  // ── Sync play/pause from state (viewers) ──
  useEffect(() => {
    if (!mediaState || !streamUrl || isSyncingRef.current) return;
    if (mediaState.updated_by === user?.id) return; // Ignore if we made the change
    const el = getMediaElement();
    if (!el) return;
    if (mediaState.is_playing && el.paused) {
      el.play().catch(() => {});
    } else if (!mediaState.is_playing && !el.paused) {
      el.pause();
    }
  }, [mediaState?.is_playing, mediaState?.updated_by, user?.id, streamUrl]);

  // ── Timeline: update currentTime from native timeupdate ──
  useEffect(() => {
    const el = getMediaElement();
    if (!el) return;
    const onTimeUpdate = () => {
      setCurrentTime(el.currentTime);
    };
    const onDurationChange = () => {
      if (el.duration && isFinite(el.duration)) setDuration(el.duration);
    };
    const onLoadedMetadata = () => {
      if (el.duration && isFinite(el.duration)) setDuration(el.duration);
    };
    el.addEventListener("timeupdate", onTimeUpdate);
    el.addEventListener("durationchange", onDurationChange);
    el.addEventListener("loadedmetadata", onLoadedMetadata);
    return () => {
      el.removeEventListener("timeupdate", onTimeUpdate);
      el.removeEventListener("durationchange", onDurationChange);
      el.removeEventListener("loadedmetadata", onLoadedMetadata);
    };
  }, [getMediaElement, streamUrl]);

  const fetchMediaState = async () => {
    const { data } = await supabase
      .from("room_media_state")
      .select("*")
      .eq("room_id", roomId)
      .maybeSingle();
    if (data) {
      setMediaState(data as MediaState);
      if (data.file_url) {
        loadStream(data.file_url);
      }
    }
  };

  const fetchPlayRequests = async () => {
    const { data } = await supabase
      .from("media_play_requests")
      .select("*")
      .eq("room_id", roomId)
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    setPlayRequests((data || []) as MediaPlayRequest[]);
  };

  const loadStream = async (fileUrl: string) => {
    if (streamUrl) URL.revokeObjectURL(streamUrl);
    setStreamLoading(true);
    try {
      const res = await fetch(fileUrl, {
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      });
      if (!res.ok) throw new Error("Failed to load media");
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      setStreamUrl(blobUrl);
      // After stream loads, sync to current position (for late joiners)
      setTimeout(() => {
        if (mediaState) syncPlayback(mediaState);
      }, 300);
    } catch {
      setStreamUrl(fileUrl);
      setTimeout(() => {
        if (mediaState) syncPlayback(mediaState);
      }, 300);
    }
    setStreamLoading(false);
  };

  const syncPlayback = (state: MediaState) => {
    isSyncingRef.current = true;
    const el = getMediaElement();
    if (el) {
      const stateAge = (Date.now() - new Date(state.updated_at).getTime()) / 1000;
      const targetTime = state.is_playing
        ? state.current_time_seconds + stateAge
        : state.current_time_seconds;

      if (Math.abs(el.currentTime - targetTime) > 0.5) {
        el.currentTime = targetTime;
      }

      if (state.is_playing && el.paused) {
        el.play().catch(() => {});
      } else if (!state.is_playing && !el.paused) {
        el.pause();
      }
    }
    setTimeout(() => { isSyncingRef.current = false; }, 500);
  };

  const stopPlayback = () => {
    if (audioRef.current) audioRef.current.pause();
    if (videoRef.current) videoRef.current.pause();
    if (streamUrl) URL.revokeObjectURL(streamUrl);
    setStreamUrl(null);
    setCurrentTime(0);
    setDuration(0);
  };

  const playFileInRoom = async (fileName: string, fileUrl: string) => {
    if (!canControl) return;
    setLoading(true);
    const { data: existing } = await supabase
      .from("room_media_state")
      .select("id")
      .eq("room_id", roomId)
      .maybeSingle();

    if (existing) {
      await supabase.from("room_media_state").update({
        file_name: fileName, file_url: fileUrl, is_playing: true,
        current_time_seconds: 0, updated_by: user?.id, updated_at: new Date().toISOString(),
      }).eq("room_id", roomId);
    } else {
      await supabase.from("room_media_state").insert({
        room_id: roomId, file_name: fileName, file_url: fileUrl,
        is_playing: true, current_time_seconds: 0, updated_by: user?.id,
      });
    }
    broadcast("load", { fileName, fileUrl });
    setLoading(false);
  };

  const togglePlayPause = async () => {
    if (!canControl || !mediaState) return;
    const el = getMediaElement();
    const ct = el?.currentTime ?? mediaState.current_time_seconds;
    const newIsPlaying = !mediaState.is_playing;

    // Update local state immediately so button reflects reality
    setMediaState((prev) => prev ? { ...prev, is_playing: newIsPlaying, current_time_seconds: ct } : prev);

    // Control the actual player
    if (el) {
      isSyncingRef.current = true;
      if (newIsPlaying) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
      setTimeout(() => { isSyncingRef.current = false; }, 300);
    }

    // Broadcast and persist
    broadcast(newIsPlaying ? "play" : "pause", { currentTime: ct });
    lastBroadcastRef.current = Date.now();

    await supabase.from("room_media_state").update({
      is_playing: newIsPlaying, updated_by: user?.id, updated_at: new Date().toISOString(),
      current_time_seconds: ct,
    }).eq("room_id", roomId);
  };

  const stopMedia = async () => {
    if (!canControl) return;
    await supabase.from("room_media_state").update({
      is_playing: false, file_name: null, file_url: null,
      current_time_seconds: 0, updated_by: user?.id, updated_at: new Date().toISOString(),
    }).eq("room_id", roomId);
    broadcast("stop");
    stopPlayback();
  };

  // Host seek via timeline
  const handleTimelineSeek = (value: number[]) => {
    if (!canControl) return;
    const el = getMediaElement();
    if (!el) return;
    const seekTo = value[0];
    el.currentTime = seekTo;
    broadcast("seek", { currentTime: seekTo });
    lastBroadcastRef.current = Date.now();
    supabase.from("room_media_state").update({
      current_time_seconds: seekTo,
      updated_by: user?.id,
      updated_at: new Date().toISOString(),
    }).eq("room_id", roomId);
  };

  // Native event handlers — only host broadcasts; viewers ignore via isSyncingRef
  const handleNativePlay = () => {
    if (isSyncingRef.current || !canControl) return;
    const el = getMediaElement();
    if (!el) return;
    const ct = el.currentTime;
    broadcast("play", { currentTime: ct });
    lastBroadcastRef.current = Date.now();
    supabase.from("room_media_state").update({
      is_playing: true, current_time_seconds: ct,
      updated_by: user?.id, updated_at: new Date().toISOString(),
    }).eq("room_id", roomId);
  };

  const handleNativePause = () => {
    if (isSyncingRef.current || !canControl) return;
    const el = getMediaElement();
    if (!el || el.ended) return;
    const ct = el.currentTime;
    broadcast("pause", { currentTime: ct });
    lastBroadcastRef.current = Date.now();
    supabase.from("room_media_state").update({
      is_playing: false, current_time_seconds: ct,
      updated_by: user?.id, updated_at: new Date().toISOString(),
    }).eq("room_id", roomId);
  };

  const handleNativeSeeked = () => {
    if (isSyncingRef.current || !canControl) return;
    const el = getMediaElement();
    if (!el) return;
    const ct = el.currentTime;
    broadcast("seek", { currentTime: ct });
    lastBroadcastRef.current = Date.now();
    supabase.from("room_media_state").update({
      current_time_seconds: ct,
      updated_by: user?.id,
      updated_at: new Date().toISOString(),
    }).eq("room_id", roomId);
  };

  // Guest: submit a play request
  const requestToPlay = async (fileName: string, fileUrl: string) => {
    if (canControl) {
      await playFileInRoom(fileName, fileUrl);
      return;
    }
    await supabase.from("media_play_requests").insert({
      room_id: roomId, user_id: user?.id, file_name: fileName, file_url: fileUrl,
    });
    toast({ title: "Request Sent", description: "Waiting for host approval to play your media." });
  };

  // Host: approve / reject
  const approveRequest = async (request: MediaPlayRequest) => {
    await supabase.from("media_play_requests").update({ status: "approved" }).eq("id", request.id);
    await playFileInRoom(request.file_name, request.file_url);
    toast({ title: "Approved", description: `Now playing ${request.file_name}` });
    if (incomingRequest?.id === request.id) setIncomingRequest(null);
  };

  const rejectRequest = async (request: MediaPlayRequest) => {
    await supabase.from("media_play_requests").update({ status: "rejected" }).eq("id", request.id);
    setPlayRequests((prev) => prev.filter((r) => r.id !== request.id));
    if (incomingRequest?.id === request.id) setIncomingRequest(null);
  };

  // ---------- Drive file fetching ----------
  const fetchDriveFiles = async (setter: (files: DriveFile[]) => void, setLoadState: (b: boolean) => void) => {
    if (!session?.access_token) return;
    setLoadState(true);
    try {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive?action=list`,
        { headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" } }
      );
      if (res.ok) {
        const data = await res.json();
        setter(data.files || []);
      }
    } catch (err) {
      console.error("Drive fetch error:", err);
    }
    setLoadState(false);
  };

  const openGuestMedia = () => {
    setShowMyMedia(true);
    fetchDriveFiles(setMyDriveFiles, setDriveLoading);
  };

  const openHostPanel = () => {
    setShowHostPanel(true);
    fetchDriveFiles(setHostDriveFiles, setHostDriveLoading);
  };

  const guestPickFile = (file: DriveFile) => {
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive?action=stream&fileId=${file.id}`;
    if (canControl) {
      playFileInRoom(file.name, url);
      setShowMyMedia(false);
    } else {
      setConfirmRequest({ name: file.name, url });
      setShowMyMedia(false);
    }
  };

  const hostPickFile = (file: DriveFile) => {
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive?action=stream&fileId=${file.id}`;
    playFileInRoom(file.name, url);
    setShowHostPanel(false);
  };

  // Guest uploads to Drive then requests to play
  const handleGuestUploadToDrive = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !session?.access_token) return;

    const allowed = ["audio/", "video/"];
    if (!allowed.some((t) => file.type.startsWith(t))) {
      toast({ title: "Invalid File", description: "Only audio/video files allowed.", variant: "destructive" });
      return;
    }

    const sanitize = (n: string) => {
      const ext = n.lastIndexOf('.') > 0 ? n.slice(n.lastIndexOf('.')) : '';
      const base = n.slice(0, n.length - ext.length)
        .replace(/[\u{1F000}-\u{1FFFF}|\u{2600}-\u{27BF}|\u{FE00}-\u{FEFF}|\u{200D}|\u{20E3}|\u{E0020}-\u{E007F}]/gu, '')
        .replace(/[^\w\s\-().,'&]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return (base || 'upload') + ext;
    };
    const safeName = sanitize(file.name);

    setUploadingToDrive(true);
    try {
      const CHUNK_THRESHOLD = 50 * 1024 * 1024;
      let uploadedFileId: string | null = null;

      if (file.size > CHUNK_THRESHOLD) {
        const initRes = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive?action=upload`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${session.access_token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              fileName: safeName,
              mimeType: file.type || "application/octet-stream",
              fileSize: file.size,
            }),
          }
        );
        if (!initRes.ok) throw new Error((await initRes.json()).error || "Failed to start upload");
        const { uploadUrl } = await initRes.json();

        const CHUNK_SIZE = 16 * 1024 * 1024;
        let offset = 0;
        while (offset < file.size) {
          const end = Math.min(offset + CHUNK_SIZE, file.size);
          const chunk = file.slice(offset, end);
          const isLast = end >= file.size;
          const chunkRes = await fetch(uploadUrl, {
            method: "PUT",
            headers: {
              "Content-Length": String(end - offset),
              "Content-Range": `bytes ${offset}-${end - 1}/${file.size}`,
              "Content-Type": file.type || "application/octet-stream",
            },
            body: chunk,
          });
          if (isLast) {
            if (!chunkRes.ok) throw new Error("Final chunk failed");
            const fileData = await chunkRes.json();
            uploadedFileId = fileData.id;
            await fetch(
              `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive?action=finalize-upload`,
              {
                method: "POST",
                headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
                body: JSON.stringify({ fileId: fileData.id }),
              }
            );
          } else if (chunkRes.status !== 308 && !chunkRes.ok) {
            throw new Error("Chunk upload failed");
          }
          offset = end;
        }
      } else {
        const formData = new FormData();
        formData.append("file", new File([file], safeName, { type: file.type }));
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive?action=upload`,
          { method: "POST", headers: { Authorization: `Bearer ${session.access_token}` }, body: formData }
        );
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Upload failed");
        }
        const data = await res.json();
        uploadedFileId = data.file?.id || data.id;
      }

      toast({ title: "Uploaded!", description: `${file.name} uploaded to your Drive.` });
      await fetchDriveFiles(setMyDriveFiles, setDriveLoading);

      if (uploadedFileId) {
        const streamFileUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive?action=stream&fileId=${uploadedFileId}`;
        if (canControl) {
          await playFileInRoom(file.name, streamFileUrl);
          setShowMyMedia(false);
        } else {
          setConfirmRequest({ name: file.name, url: streamFileUrl });
          setShowMyMedia(false);
        }
      }
    } catch (err: any) {
      toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
    }
    setUploadingToDrive(false);
    if (driveFileInputRef.current) driveFileInputRef.current.value = "";
  };

  // Direct file upload to storage bucket (quick play)
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !session) return;

    const allowed = ["audio/", "video/"];
    if (!allowed.some((t) => file.type.startsWith(t))) {
      toast({ title: "Invalid File", description: "Only audio/video files allowed.", variant: "destructive" });
      return;
    }

    setLoading(true);
    const filePath = `${user.id}/${Date.now()}_${file.name}`;
    const { error } = await supabase.storage.from("user-media").upload(filePath, file);
    if (error) {
      toast({ title: "Upload Failed", description: error.message, variant: "destructive" });
      setLoading(false);
      return;
    }

    const { data: urlData } = supabase.storage.from("user-media").getPublicUrl(filePath);
    if (canControl) {
      await playFileInRoom(file.name, urlData.publicUrl);
    } else {
      setConfirmRequest({ name: file.name, url: urlData.publicUrl });
    }
    setLoading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType?.startsWith("video/")) return <Video className="w-5 h-5 text-accent" />;
    return <Music className="w-5 h-5 text-primary" />;
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  const formatTime = (seconds: number) => {
    if (!isFinite(seconds) || seconds < 0) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <>
      <Card className="glass-card border-primary/20 overflow-hidden">
        <CardContent className="p-0">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-border/50">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                {isVideoFile ? <Video className="w-4 h-4 text-primary" /> : <Music className="w-4 h-4 text-primary" />}
              </div>
              <div>
                <h3 className="font-display font-semibold text-sm">Room Media Player</h3>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  {mediaControlMode === "host_only" ? (
                    <><Shield className="w-3 h-3" /> Host controls</>
                  ) : (
                    <><ShieldCheck className="w-3 h-3" /> Open controls</>
                  )}
                </p>
              </div>
            </div>
            {mediaState?.is_playing && (
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span className="text-xs text-red-400 font-medium">LIVE</span>
              </div>
            )}
          </div>

          {/* Player Area */}
          {streamLoading && (
            <div className="flex items-center justify-center py-16 bg-black/30">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <span className="ml-3 text-sm text-muted-foreground">Loading media...</span>
            </div>
          )}

          {mediaState?.file_url && streamUrl && !streamLoading && (
            <>
              {isVideoFile ? (
                <video
                  ref={videoRef}
                  src={streamUrl}
                  className="w-full aspect-video bg-black"
                  controls={false}
                  autoPlay={mediaState.is_playing}
                  onEnded={() => { if (canControl) stopMedia(); }}
                  onPlay={handleNativePlay}
                  onPause={handleNativePause}
                  onSeeked={handleNativeSeeked}
                />
              ) : (
                <div className="relative bg-gradient-to-br from-background via-secondary/20 to-background">
                  <div className="flex items-center justify-center py-16">
                    <div className="text-center">
                      <div className={`w-24 h-24 mx-auto rounded-full bg-primary/20 flex items-center justify-center mb-4 ${mediaState.is_playing ? "animate-pulse" : ""}`}>
                        <Music className="w-12 h-12 text-primary" />
                      </div>
                      <p className="text-sm font-medium truncate max-w-[200px] mx-auto">{mediaState.file_name}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {mediaState.is_playing ? "Now Playing" : "Paused"}
                      </p>
                    </div>
                  </div>
                  <audio
                    ref={audioRef}
                    src={streamUrl}
                    autoPlay={mediaState.is_playing}
                    onEnded={() => { if (canControl) stopMedia(); }}
                    onPlay={handleNativePlay}
                    onPause={handleNativePause}
                    onSeeked={handleNativeSeeked}
                  />
                </div>
              )}

              {/* ── Timeline / Seekbar ── */}
              <div className="px-4 py-2 bg-secondary/20 border-t border-border/30">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-muted-foreground font-mono w-10 text-right">
                    {formatTime(currentTime)}
                  </span>
                  <Slider
                    value={[currentTime]}
                    max={duration || 1}
                    step={0.5}
                    onValueChange={canControl ? handleTimelineSeek : undefined}
                    disabled={!canControl}
                    className={`flex-1 ${!canControl ? "opacity-70 pointer-events-none" : ""}`}
                  />
                  <span className="text-[10px] text-muted-foreground font-mono w-10">
                    {formatTime(duration)}
                  </span>
                </div>
              </div>
            </>
          )}

          {!mediaState?.file_url && !streamLoading && (
            <div className="flex flex-col items-center justify-center py-16 bg-black/10">
              <div className="w-16 h-16 rounded-full bg-muted/30 flex items-center justify-center mb-3">
                <Play className="w-8 h-8 text-muted-foreground/50" />
              </div>
              <p className="text-sm text-muted-foreground">No media playing</p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                {canControl ? "Upload or select a file to play" : "Waiting for host to play media"}
              </p>
            </div>
          )}

          {/* Controls */}
          <div className="p-4 bg-secondary/20 border-t border-border/50">
            <div className="flex items-center gap-2 flex-wrap">
              {canControl && mediaState?.file_url && (
                <>
                  <Button size="sm" variant="outline" onClick={togglePlayPause} className="gap-1.5">
                    {mediaState.is_playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {mediaState.is_playing ? "Pause" : "Play"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={stopMedia} className="gap-1.5 text-destructive border-destructive/30">
                    <Square className="w-4 h-4" />
                    Stop
                  </Button>
                </>
              )}

              {isHost && (
                <Button size="sm" variant="default" onClick={openHostPanel} className="gap-1.5">
                  <MonitorPlay className="w-4 h-4" />
                  My Media
                </Button>
              )}

              {!isHost && (
                <Button size="sm" variant="outline" onClick={openGuestMedia} className="gap-1.5">
                  <FolderOpen className="w-4 h-4" />
                  My Files
                </Button>
              )}

              <input ref={fileInputRef} type="file" accept="audio/*,video/*" className="hidden" onChange={handleFileSelect} />
              <Button
                size="sm"
                variant={canControl ? "default" : "outline"}
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                className="gap-1.5 ml-auto"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {canControl ? "Quick Play" : "Upload & Request"}
              </Button>
            </div>
          </div>

          {/* Host: Pending play requests list */}
          {isHost && playRequests.length > 0 && (
            <div className="p-4 border-t border-border/50 bg-accent/5">
              <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-3 flex items-center gap-1.5">
                <Hand className="w-3.5 h-3.5" />
                Media Play Requests ({playRequests.length})
              </h4>
              <div className="space-y-2">
                {playRequests.map((req) => {
                  const profile = profiles[req.user_id];
                  return (
                    <div key={req.id} className="flex items-center justify-between bg-secondary/30 rounded-lg p-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{req.file_name}</p>
                        <p className="text-xs text-muted-foreground">
                          by {profile?.display_name || profile?.email || "Unknown"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 ml-2">
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-green-500" onClick={() => approveRequest(req)}>
                          <Check className="w-4 h-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => rejectRequest(req)}>
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ====== HOST: Incoming request popup ====== */}
      <Dialog open={!!incomingRequest} onOpenChange={() => setIncomingRequest(null)}>
        <DialogContent className="bg-card border-border sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2">
              <Hand className="w-5 h-5 text-primary" />
              Media Share Request
            </DialogTitle>
            <DialogDescription>
              A room member wants to share media with everyone.
            </DialogDescription>
          </DialogHeader>
          {incomingRequest && (
            <div className="space-y-4">
              <div className="bg-secondary/30 rounded-lg p-4">
                <p className="text-sm font-medium">{incomingRequest.file_name}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Requested by {profiles[incomingRequest.user_id]?.display_name || profiles[incomingRequest.user_id]?.email || "Unknown"}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="default" className="flex-1 gap-1.5" onClick={() => approveRequest(incomingRequest)}>
                  <Check className="w-4 h-4" />
                  Accept & Play
                </Button>
                <Button variant="outline" className="flex-1 gap-1.5 text-destructive border-destructive/30" onClick={() => rejectRequest(incomingRequest)}>
                  <X className="w-4 h-4" />
                  Reject
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ====== GUEST: Confirm request dialog ====== */}
      <AlertDialog open={!!confirmRequest} onOpenChange={() => setConfirmRequest(null)}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle>Request to Play Media</AlertDialogTitle>
            <AlertDialogDescription>
              Send a request to the host to play "{confirmRequest?.name}"? The host will see a popup to accept or reject.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmRequest) requestToPlay(confirmRequest.name, confirmRequest.url);
                setConfirmRequest(null);
              }}
            >
              Send Request
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ====== GUEST: My Drive Files dialog ====== */}
      <Dialog open={showMyMedia} onOpenChange={setShowMyMedia}>
        <DialogContent className="bg-card border-border sm:max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-primary" />
              My Drive Files
            </DialogTitle>
            <DialogDescription>
              Pick a file from your Google Drive storage or upload a new one.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            <input ref={driveFileInputRef} type="file" accept="audio/*,video/*" className="hidden" onChange={handleGuestUploadToDrive} />
            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={() => driveFileInputRef.current?.click()}
              disabled={uploadingToDrive}
            >
              {uploadingToDrive ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {uploadingToDrive ? "Uploading to Drive..." : "Upload New File to Drive"}
            </Button>

            {driveLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : myDriveFiles.length === 0 ? (
              <div className="text-center py-8">
                <FolderOpen className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No media files in your Drive</p>
                <p className="text-xs text-muted-foreground mt-1">Upload a file to get started</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {myDriveFiles.map((file) => (
                  <Card
                    key={file.id}
                    className="glass-card cursor-pointer hover:scale-[1.02] transition-transform overflow-hidden"
                    onClick={() => guestPickFile(file)}
                  >
                    <div className="aspect-square bg-gradient-to-br from-secondary/50 via-background to-secondary/30 flex items-center justify-center relative group">
                      {getFileIcon(file.mimeType)}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                          <Play className="w-4 h-4 text-primary-foreground ml-0.5" />
                        </div>
                      </div>
                    </div>
                    <CardContent className="p-2">
                      <p className="text-xs font-medium truncate">{file.name}</p>
                      <p className="text-[10px] text-muted-foreground">{formatBytes(file.size)}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ====== HOST: Media Panel dialog ====== */}
      <Dialog open={showHostPanel} onOpenChange={setShowHostPanel}>
        <DialogContent className="bg-card border-border sm:max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2">
              <MonitorPlay className="w-5 h-5 text-primary" />
              Host Media Panel
            </DialogTitle>
            <DialogDescription>
              Choose a file from your Google Drive to show to the room.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {hostDriveLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : hostDriveFiles.length === 0 ? (
              <div className="text-center py-8">
                <FolderOpen className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No media files in your Drive</p>
                <p className="text-xs text-muted-foreground mt-1">Upload files from the Lobby storage first</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {hostDriveFiles.map((file) => (
                  <Card
                    key={file.id}
                    className="glass-card cursor-pointer hover:scale-[1.02] transition-transform overflow-hidden"
                    onClick={() => hostPickFile(file)}
                  >
                    <div className="aspect-square bg-gradient-to-br from-secondary/50 via-background to-secondary/30 flex items-center justify-center relative group">
                      {getFileIcon(file.mimeType)}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                          <Play className="w-4 h-4 text-primary-foreground ml-0.5" />
                        </div>
                      </div>
                    </div>
                    <CardContent className="p-2">
                      <p className="text-xs font-medium truncate">{file.name}</p>
                      <p className="text-[10px] text-muted-foreground">{formatBytes(file.size)}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default RoomMediaPlayer;

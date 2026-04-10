import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface InvitationEmailRequest {
  invitedEmail: string;
  roomName: string;
  roomCode: string;
  inviterName: string;
  roomUrl: string;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Authenticate the request
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: "Missing authorization header" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData.user) {
      return new Response(
        JSON.stringify({ success: false, error: "Invalid or expired token" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    console.log("Processing invitation email request...");

    const { invitedEmail, roomName, roomCode, inviterName, roomUrl }: InvitationEmailRequest = await req.json();

    if (!invitedEmail || !roomName || !roomCode || !inviterName || !roomUrl) {
      return new Response(
        JSON.stringify({ success: false, error: "Missing required fields" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    console.log(`Sending invitation to ${invitedEmail} for room "${roomName}"`);

    // Use Resend API
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="margin:0;padding:0;background-color:#0a0a0f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0a0a0f;padding:40px 20px;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
                <!-- Logo -->
                <tr>
                  <td align="center" style="padding-bottom:32px;">
                    <span style="font-size:32px;font-weight:800;background:linear-gradient(135deg,#8B5CF6,#EC4899);-webkit-background-clip:text;-webkit-text-fill-color:transparent;letter-spacing:-0.5px;">🎬 CineSphere</span>
                  </td>
                </tr>
                <!-- Main Card -->
                <tr>
                  <td style="background:linear-gradient(145deg,#1a1a2e,#16213e);border-radius:16px;padding:40px 32px;border:1px solid rgba(139,92,246,0.25);box-shadow:0 20px 60px rgba(0,0,0,0.4);">
                    <!-- Emoji Header -->
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center" style="padding-bottom:24px;">
                          <div style="width:72px;height:72px;border-radius:50%;background:linear-gradient(135deg,rgba(139,92,246,0.3),rgba(236,72,153,0.3));display:inline-flex;align-items:center;justify-content:center;font-size:36px;line-height:72px;">🎉</div>
                        </td>
                      </tr>
                    </table>
                    <!-- Title -->
                    <h1 style="margin:0 0 8px;font-size:26px;font-weight:700;color:#ffffff;text-align:center;letter-spacing:-0.3px;">You're Invited!</h1>
                    <p style="margin:0 0 28px;font-size:15px;color:#a0a0b8;text-align:center;line-height:1.6;">
                      <span style="color:#8B5CF6;font-weight:600;">${inviterName}</span> has invited you to join their watch room on CineSphere
                    </p>
                    <!-- Room Info Box -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="background:rgba(139,92,246,0.08);border-radius:12px;border:1px solid rgba(139,92,246,0.15);margin-bottom:28px;">
                      <tr>
                        <td style="padding:20px 24px;">
                          <table width="100%" cellpadding="0" cellspacing="0">
                            <tr>
                              <td>
                                <p style="margin:0 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:1.5px;color:#666680;font-weight:600;">Room Name</p>
                                <p style="margin:0 0 16px;font-size:18px;font-weight:600;color:#ffffff;">${roomName}</p>
                              </td>
                            </tr>
                            <tr>
                              <td>
                                <p style="margin:0 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:1.5px;color:#666680;font-weight:600;">Room Code</p>
                                <p style="margin:0;font-family:'Courier New',monospace;font-size:24px;font-weight:800;letter-spacing:4px;color:#8B5CF6;">${roomCode}</p>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                    <!-- CTA Button -->
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center">
                          <a href="${roomUrl}" style="display:inline-block;background:linear-gradient(135deg,#8B5CF6,#EC4899);color:#ffffff;padding:14px 40px;border-radius:10px;text-decoration:none;font-weight:700;font-size:16px;letter-spacing:0.3px;box-shadow:0 8px 24px rgba(139,92,246,0.35);">Join Room Now</a>
                        </td>
                      </tr>
                    </table>
                    <p style="margin:24px 0 0;font-size:13px;color:#55576d;text-align:center;line-height:1.5;">
                      You can also open CineSphere and enter the room code manually.
                    </p>
                  </td>
                </tr>
                <!-- Footer -->
                <tr>
                  <td style="padding:28px 0 0;text-align:center;">
                    <p style="margin:0 0 8px;font-size:13px;color:#44445a;">If you didn't expect this invitation, you can safely ignore this email.</p>
                    <p style="margin:0;font-size:12px;color:#33334a;">© ${new Date().getFullYear()} CineSphere. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "CineSphere <onboarding@resend.dev>",
        to: [invitedEmail],
        subject: `🎬 You've been invited to "${roomName}" on CineSphere!`,
        html: emailHtml,
      }),
    });

    const emailResponse = await res.json();

    if (!res.ok) {
      console.error("Resend error:", emailResponse);
      throw new Error(emailResponse.message || "Failed to send email");
    }

    console.log("Email sent successfully:", emailResponse);

    // Log the invitation email event for analytics
    await supabase.from("site_analytics").insert({
      event_type: "invitation_email",
      user_id: userData.user.id,
      metadata: { invited_email: invitedEmail, room_name: roomName },
    });

    return new Response(JSON.stringify({ success: true, data: emailResponse }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error: any) {
    console.error("Error sending invitation email:", error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
});

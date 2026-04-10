import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { admin_id, password } = await req.json();

    if (!admin_id || !password) {
      return new Response(
        JSON.stringify({ error: "Missing credentials" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Rate limiting: check recent failed attempts (max 5 in 15 minutes)
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count: recentFailures } = await supabase
      .from("admin_auth_attempts")
      .select("*", { count: "exact", head: true })
      .eq("admin_id", admin_id)
      .eq("success", false)
      .gte("attempted_at", fifteenMinAgo);

    if ((recentFailures ?? 0) >= 5) {
      return new Response(
        JSON.stringify({ error: "Too many failed attempts. Try again later." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify password using secure bcrypt comparison via RPC
    const { data: isValid, error: rpcError } = await supabase
      .rpc("verify_admin_password", { p_admin_id: admin_id, p_password: password });

    if (rpcError) {
      console.error("RPC error:", rpcError);
      return new Response(
        JSON.stringify({ error: "Server error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Generate session token
    const encoder = new TextEncoder();
    const data = encoder.encode(admin_id + Date.now().toString() + crypto.randomUUID());
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const sessionToken = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

    // Log the attempt with session token
    await supabase.from("admin_auth_attempts").insert({
      admin_id,
      success: !!isValid,
      session_token: isValid ? sessionToken : null,
    });

    if (isValid) {
      return new Response(
        JSON.stringify({ success: true, session_token: sessionToken }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      return new Response(
        JSON.stringify({ success: false, error: "Invalid credentials" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  } catch (err) {
    console.error("Error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

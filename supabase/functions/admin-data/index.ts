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
    const { session_token, include_complaints } = await req.json();
    if (!session_token) {
      return new Response(
        JSON.stringify({ error: "Missing session token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Validate session token against stored tokens (valid for 24 hours)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: adminCheck } = await supabase
      .from("admin_auth_attempts")
      .select("admin_id")
      .eq("session_token", session_token)
      .eq("success", true)
      .gte("attempted_at", twentyFourHoursAgo)
      .maybeSingle();

    if (!adminCheck) {
      return new Response(
        JSON.stringify({ error: "Invalid or expired admin session" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

    const queries: Promise<any>[] = [
      supabase.from("profiles").select("*", { count: "exact", head: true }),
      supabase.from("rooms").select("*", { count: "exact", head: true }),
      supabase.from("site_analytics").select("event_type, created_at, metadata"),
      supabase.from("user_storage").select("storage_used_bytes"),
      supabase.from("profiles").select("id, email, display_name, created_at").order("created_at", { ascending: false }).limit(10),
      supabase.from("site_analytics").select("*", { count: "exact", head: true }).eq("event_type", "password_reset_email").gte("created_at", todayStart),
      supabase.from("site_analytics").select("*", { count: "exact", head: true }).eq("event_type", "password_reset_email").gte("created_at", monthStart),
      supabase.from("site_analytics").select("*", { count: "exact", head: true }).eq("event_type", "invitation_email").gte("created_at", todayStart),
      supabase.from("site_analytics").select("*", { count: "exact", head: true }).eq("event_type", "invitation_email").gte("created_at", monthStart),
    ];

    // Add complaints query
    if (include_complaints) {
      queries.push(
        supabase.from("complaints_feedback").select("*").order("created_at", { ascending: false }).limit(100)
      );
    }

    const results = await Promise.all(queries);

    const [
      { count: usersCount },
      { count: roomsCount },
      { data: analyticsData },
      { data: storageData },
      { data: usersData },
      { count: emailsTodayCount },
      { count: emailsMonthCount },
      { count: invitesTodayCount },
      { count: invitesMonthCount },
    ] = results;

    const complaintsData = include_complaints && results[9] ? results[9].data : [];

    const visitors = analyticsData?.filter((e: any) => e.event_type === "page_view").length || 0;
    const logins = analyticsData?.filter((e: any) => e.event_type === "login").length || 0;
    const interactions = analyticsData?.filter((e: any) => e.event_type === "interaction").length || 0;
    const searches = analyticsData?.filter((e: any) => e.event_type === "search").length || 0;
    const totalStorage = storageData?.reduce((acc: number, curr: any) => acc + (curr.storage_used_bytes || 0), 0) || 0;

    return new Response(
      JSON.stringify({
        analytics: {
          totalVisitors: visitors,
          totalLogins: logins,
          totalInteractions: interactions,
          totalSearches: searches,
          totalUsers: usersCount || 0,
          totalRooms: roomsCount || 0,
          totalStorageUsed: totalStorage,
          emailsToday: emailsTodayCount || 0,
          emailsThisMonth: emailsMonthCount || 0,
          invitesToday: invitesTodayCount || 0,
          invitesThisMonth: invitesMonthCount || 0,
        },
        recentUsers: usersData || [],
        analyticsEvents: analyticsData || [],
        complaints: complaintsData || [],
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

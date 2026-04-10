import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import {
  Users,
  LogIn,
  MousePointerClick,
  Search,
  Eye,
  EyeOff,
  HardDrive,
  Tv,
  Loader2,
  Terminal,
  Wifi,
  Activity,
  Database,
  RefreshCw,
  Skull,
  Zap,
  Mail,
  AlertTriangle,
  MessageSquare,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { format, subDays } from "date-fns";

interface AnalyticsSummary {
  totalVisitors: number;
  totalLogins: number;
  totalInteractions: number;
  totalSearches: number;
  totalUsers: number;
  totalRooms: number;
  totalStorageUsed: number;
  emailsToday: number;
  emailsThisMonth: number;
  invitesToday: number;
  invitesThisMonth: number;
}

interface DailyStats {
  date: string;
  logins: number;
  interactions: number;
}

interface RecentUser {
  id: string;
  email: string | null;
  display_name: string | null;
  created_at: string;
}

interface ComplaintFeedback {
  id: string;
  name: string;
  email: string;
  type: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

const Admin = () => {
  const { toast } = useToast();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminId, setAdminId] = useState("");
  const [adminSession, setAdminSession] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [analytics, setAnalytics] = useState<AnalyticsSummary>({
    totalVisitors: 0,
    totalLogins: 0,
    totalInteractions: 0,
    totalSearches: 0,
    totalUsers: 0,
    totalRooms: 0,
    totalStorageUsed: 0,
    emailsToday: 0,
    emailsThisMonth: 0,
    invitesToday: 0,
    invitesThisMonth: 0,
  });
  const [dailyStats, setDailyStats] = useState<DailyStats[]>([]);
  const [recentUsers, setRecentUsers] = useState<RecentUser[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [liveIndicator, setLiveIndicator] = useState(true);
  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);
  const [complaints, setComplaints] = useState<ComplaintFeedback[]>([]);
  const [complaintsExpanded, setComplaintsExpanded] = useState(true);
  const [complaintsFilter, setComplaintsFilter] = useState<"all" | "complaint" | "feedback">("all");

  const addTerminalLog = (message: string) => {
    const timestamp = format(new Date(), "HH:mm:ss");
    setTerminalLogs((prev) => [`[${timestamp}] ${message}`, ...prev.slice(0, 19)]);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-auth`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ admin_id: adminId, password }),
        }
      );
      const result = await res.json();

      if (result.success && result.session_token) {
        setIsAuthenticated(true);
        setAdminSession(result.session_token);
        toast({
          title: "Access Granted",
          description: "Welcome to the command center.",
        });
        addTerminalLog("SYSTEM: Admin authentication successful");
        fetchAnalytics(result.session_token);
        fetchComplaints(result.session_token);
      } else {
        toast({
          title: "Access Denied",
          description: "Invalid credentials.",
          variant: "destructive",
        });
        addTerminalLog("ERROR: Authentication failed - invalid credentials");
      }
    } catch (error) {
      toast({
        title: "Access Denied",
        description: "Failed to verify credentials.",
        variant: "destructive",
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!isAuthenticated) return;

    addTerminalLog("SYSTEM: Initializing real-time monitoring...");

    const channel = supabase
      .channel("admin-realtime-v3")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "profiles" },
        (payload) => {
          addTerminalLog(`NEW USER: ${payload.new.email || payload.new.display_name || "Unknown"} joined`);
          setRecentUsers((prev) => [payload.new as RecentUser, ...prev.slice(0, 9)]);
          setAnalytics((prev) => ({ ...prev, totalUsers: prev.totalUsers + 1 }));
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "rooms" },
        (payload) => {
          addTerminalLog(`NEW ROOM: "${payload.new.name}" created`);
          setAnalytics((prev) => ({ ...prev, totalRooms: prev.totalRooms + 1 }));
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "site_analytics" },
        (payload) => {
          const eventType = payload.new.event_type;
          const metadata = payload.new.metadata as Record<string, any> | null;
          let logMessage = `EVENT: ${eventType.toUpperCase()}`;
          if (metadata?.page) logMessage += ` - ${metadata.page}`;
          addTerminalLog(logMessage);
          setAnalytics((prev) => ({
            ...prev,
            totalVisitors: eventType === "page_view" ? prev.totalVisitors + 1 : prev.totalVisitors,
            totalLogins: eventType === "login" ? prev.totalLogins + 1 : prev.totalLogins,
            totalInteractions: eventType === "interaction" ? prev.totalInteractions + 1 : prev.totalInteractions,
            totalSearches: eventType === "search" ? prev.totalSearches + 1 : prev.totalSearches,
          }));
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "complaints_feedback" },
        (payload) => {
          const entry = payload.new as ComplaintFeedback;
          addTerminalLog(`NEW ${entry.type.toUpperCase()}: "${entry.subject}" from ${entry.name}`);
          setComplaints((prev) => [entry, ...prev]);
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          addTerminalLog("SYSTEM: Real-time connection established");
        } else if (status === "CHANNEL_ERROR") {
          addTerminalLog("ERROR: Real-time connection failed");
        }
      });

    const blinkInterval = setInterval(() => {
      setLiveIndicator((prev) => !prev);
    }, 1000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(blinkInterval);
    };
  }, [isAuthenticated]);

  const fetchComplaints = async (sessionToken?: string) => {
    const token = sessionToken || adminSession;
    if (!token) return;

    try {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-data`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_token: token, include_complaints: true }),
        }
      );
      const result = await res.json();
      if (result.complaints) {
        setComplaints(result.complaints);
      }
    } catch (error) {
      console.error("Error fetching complaints:", error);
    }
  };

  const fetchAnalytics = async (sessionToken?: string) => {
    const token = sessionToken || adminSession;
    if (!token) return;

    setDataLoading(true);
    addTerminalLog("SYSTEM: Fetching analytics data...");

    try {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-data`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_token: token, include_complaints: true }),
        }
      );
      const result = await res.json();

      if (result.error) {
        throw new Error(result.error);
      }

      setAnalytics(result.analytics);
      setRecentUsers(result.recentUsers);
      if (result.complaints) {
        setComplaints(result.complaints);
      }

      const events = result.analyticsEvents || [];
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const date = subDays(new Date(), i);
        const dateStr = format(date, "yyyy-MM-dd");
        const dayLogins = events.filter(
          (e: any) => e.event_type === "login" && e.created_at.startsWith(dateStr)
        ).length;
        const dayInteractions = events.filter(
          (e: any) => e.event_type === "interaction" && e.created_at.startsWith(dateStr)
        ).length;
        return {
          date: format(date, "MMM d"),
          logins: dayLogins,
          interactions: dayInteractions,
        };
      }).reverse();

      setDailyStats(last7Days);
      addTerminalLog(`SYSTEM: Loaded ${result.analytics.totalUsers} users, ${result.analytics.totalRooms} rooms`);
    } catch (error) {
      console.error("Error fetching analytics:", error);
      addTerminalLog("ERROR: Failed to fetch analytics data");
    }
    setDataLoading(false);
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const filteredComplaints = complaints.filter(
    (c) => complaintsFilter === "all" || c.type === complaintsFilter
  );

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-black">
        <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-green-900/20 via-black to-black" />
        <div className="fixed inset-0 opacity-5">
          <div className="absolute inset-0 bg-[linear-gradient(transparent_50%,_rgba(0,255,0,0.1)_50%)] bg-[length:100%_4px]" />
        </div>
        <Header />
        <main className="relative pt-24 sm:pt-32 pb-20 px-4 sm:px-6">
          <div className="container mx-auto max-w-md">
            <Card className="bg-black/80 border-green-500/30 backdrop-blur-sm">
              <CardHeader className="text-center">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-green-500/10 border border-green-500/50 flex items-center justify-center mx-auto mb-4 animate-pulse">
                  <Skull className="w-8 h-8 sm:w-10 sm:h-10 text-green-500" />
                </div>
                <CardTitle className="text-xl sm:text-2xl font-mono text-green-500 tracking-wider">
                  [ACCESS TERMINAL]
                </CardTitle>
                <CardDescription className="text-green-500/70 font-mono text-xs sm:text-sm">
                  Enter credentials to access command center
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="adminId" className="text-green-500 font-mono text-xs sm:text-sm">
                      ADMIN_ID:
                    </Label>
                    <Input
                      id="adminId"
                      value={adminId}
                      onChange={(e) => setAdminId(e.target.value)}
                      className="bg-black border-green-500/50 text-green-500 font-mono placeholder:text-green-500/30 focus:border-green-500"
                      placeholder="enter_admin_id"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password" className="text-green-500 font-mono text-xs sm:text-sm">
                      PASSWORD:
                    </Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="bg-black border-green-500/50 text-green-500 font-mono placeholder:text-green-500/30 focus:border-green-500 pr-10"
                        placeholder="••••••••"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-green-500/50 hover:text-green-500 transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="w-full bg-green-500/20 border border-green-500 text-green-500 hover:bg-green-500/30 font-mono"
                    disabled={loading}
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                    {loading ? "AUTHENTICATING..." : ">> AUTHORIZE <<"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-green-500">
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-green-900/10 via-black to-black pointer-events-none" />
      <div className="fixed inset-0 opacity-[0.02] pointer-events-none">
        <div className="absolute inset-0 bg-[linear-gradient(transparent_50%,_rgba(0,255,0,0.1)_50%)] bg-[length:100%_4px]" />
      </div>

      <Header />
      <main className="relative pt-24 sm:pt-32 pb-20 px-4 sm:px-6">
        <div className="container mx-auto">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 sm:mb-8">
            <div className="flex items-center gap-3 sm:gap-4">
              <Terminal className="w-6 h-6 sm:w-8 sm:h-8 text-green-500" />
              <div>
                <h1 className="text-xl sm:text-2xl md:text-3xl font-mono font-bold tracking-wider">
                  COMMAND_CENTER
                </h1>
                <div className="flex items-center gap-2 text-xs sm:text-sm font-mono text-green-500/70">
                  <div className={`w-2 h-2 rounded-full ${liveIndicator ? "bg-green-500" : "bg-green-500/30"} transition-colors`} />
                  LIVE MONITORING
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                onClick={() => { fetchAnalytics(); fetchComplaints(); }}
                className="flex-1 sm:flex-none border-green-500/50 text-green-500 hover:bg-green-500/10 font-mono text-xs sm:text-sm"
              >
                <RefreshCw className="w-3 h-3 sm:w-4 sm:h-4 mr-1 sm:mr-2" />
                REFRESH
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setIsAuthenticated(false); setAdminSession(""); }}
                className="flex-1 sm:flex-none border-red-500/50 text-red-500 hover:bg-red-500/10 font-mono text-xs sm:text-sm"
              >
                DISCONNECT
              </Button>
            </div>
          </div>

          {dataLoading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-4">
              <Loader2 className="w-10 h-10 sm:w-12 sm:h-12 animate-spin text-green-500" />
              <p className="font-mono text-green-500/70 text-sm">Loading system data...</p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
                <div className="lg:col-span-8 space-y-4 sm:space-y-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4">
                    {[
                      { label: "VISITORS", value: analytics.totalVisitors, icon: Eye },
                      { label: "LOGINS", value: analytics.totalLogins, icon: LogIn },
                      { label: "ACTIONS", value: analytics.totalInteractions, icon: MousePointerClick },
                      { label: "SEARCHES", value: analytics.totalSearches, icon: Search },
                    ].map((stat) => (
                      <Card key={stat.label} className="bg-black/60 border-green-500/30 backdrop-blur-sm">
                        <CardContent className="pt-3 pb-3 sm:pt-4 sm:pb-4 px-3 sm:px-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-[10px] sm:text-xs font-mono text-green-500/70">{stat.label}</p>
                              <p className="text-lg sm:text-2xl font-mono font-bold text-green-500">{stat.value}</p>
                            </div>
                            <stat.icon className="w-5 h-5 sm:w-6 sm:h-6 text-green-500/50" />
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-4">
                    <Card className="bg-black/60 border-green-500/30 backdrop-blur-sm">
                      <CardContent className="pt-3 pb-3 sm:pt-4 sm:pb-4 px-3 sm:px-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <Users className="w-4 h-4 sm:w-5 sm:h-5 text-green-500/50 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] sm:text-xs font-mono text-green-500/70">USERS</p>
                            <p className="text-base sm:text-xl font-mono font-bold text-green-500">{analytics.totalUsers}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-black/60 border-green-500/30 backdrop-blur-sm">
                      <CardContent className="pt-3 pb-3 sm:pt-4 sm:pb-4 px-3 sm:px-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <Tv className="w-4 h-4 sm:w-5 sm:h-5 text-green-500/50 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] sm:text-xs font-mono text-green-500/70">ROOMS</p>
                            <p className="text-base sm:text-xl font-mono font-bold text-green-500">{analytics.totalRooms}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-black/60 border-green-500/30 backdrop-blur-sm">
                      <CardContent className="pt-3 pb-3 sm:pt-4 sm:pb-4 px-3 sm:px-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <Database className="w-4 h-4 sm:w-5 sm:h-5 text-green-500/50 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] sm:text-xs font-mono text-green-500/70">STORAGE</p>
                            <p className="text-base sm:text-xl font-mono font-bold text-green-500 truncate">{formatBytes(analytics.totalStorageUsed)}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-black/60 border-cyan-500/30 backdrop-blur-sm">
                      <CardContent className="pt-3 pb-3 sm:pt-4 sm:pb-4 px-3 sm:px-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <Mail className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-500/50 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] sm:text-xs font-mono text-cyan-500/70">MAIL/DAY</p>
                            <p className="text-base sm:text-xl font-mono font-bold text-cyan-500">{analytics.emailsToday}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-black/60 border-cyan-500/30 backdrop-blur-sm">
                      <CardContent className="pt-3 pb-3 sm:pt-4 sm:pb-4 px-3 sm:px-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <Mail className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-500/50 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] sm:text-xs font-mono text-cyan-500/70">MAIL/MO</p>
                            <p className="text-base sm:text-xl font-mono font-bold text-cyan-500">{analytics.emailsThisMonth}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:gap-4">
                    <Card className="bg-black/60 border-pink-500/30 backdrop-blur-sm">
                      <CardContent className="pt-3 pb-3 sm:pt-4 sm:pb-4 px-3 sm:px-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <Mail className="w-4 h-4 sm:w-5 sm:h-5 text-pink-500/50 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] sm:text-xs font-mono text-pink-500/70">INVITE/DAY</p>
                            <p className="text-base sm:text-xl font-mono font-bold text-pink-500">{analytics.invitesToday}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-black/60 border-pink-500/30 backdrop-blur-sm">
                      <CardContent className="pt-3 pb-3 sm:pt-4 sm:pb-4 px-3 sm:px-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <Mail className="w-4 h-4 sm:w-5 sm:h-5 text-pink-500/50 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] sm:text-xs font-mono text-pink-500/70">INVITE/MO</p>
                            <p className="text-base sm:text-xl font-mono font-bold text-pink-500">{analytics.invitesThisMonth}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  <Card className="bg-black/60 border-green-500/30 backdrop-blur-sm">
                    <CardHeader className="pb-2 px-4 sm:px-6">
                      <CardTitle className="flex items-center gap-2 font-mono text-green-500 text-sm sm:text-base">
                        <Activity className="w-4 h-4 sm:w-5 sm:h-5" />
                        ACTIVITY_MATRIX
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-4 sm:px-6">
                      <div className="space-y-2 sm:space-y-3">
                        {dailyStats.map((day) => (
                          <div key={day.date} className="flex items-center gap-2 sm:gap-4">
                            <div className="w-10 sm:w-14 text-[10px] sm:text-xs font-mono text-green-500/70">{day.date}</div>
                            <div className="flex-1 space-y-1">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-1 sm:h-1.5 bg-green-500/10 rounded-full overflow-hidden">
                                  <div className="h-full bg-green-500 rounded-full transition-all" style={{ width: `${Math.min((day.logins / 10) * 100, 100)}%` }} />
                                </div>
                                <span className="text-[10px] sm:text-xs font-mono w-4 sm:w-6 text-right">{day.logins}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-1 sm:h-1.5 bg-cyan-500/10 rounded-full overflow-hidden">
                                  <div className="h-full bg-cyan-500 rounded-full transition-all" style={{ width: `${Math.min((day.interactions / 50) * 100, 100)}%` }} />
                                </div>
                                <span className="text-[10px] sm:text-xs font-mono w-4 sm:w-6 text-right">{day.interactions}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <div className="lg:col-span-4 space-y-4 sm:space-y-6">
                  <Card className="bg-black/80 border-green-500/30 backdrop-blur-sm">
                    <CardHeader className="pb-2 px-4 sm:px-6">
                      <CardTitle className="flex items-center gap-2 font-mono text-green-500 text-xs sm:text-sm">
                        <Terminal className="w-3 h-3 sm:w-4 sm:h-4" />
                        LIVE_FEED
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-4 sm:px-6">
                      <div className="h-40 sm:h-48 overflow-y-auto font-mono text-[10px] sm:text-xs space-y-1 bg-black/50 rounded p-2 border border-green-500/20">
                        {terminalLogs.length === 0 ? (
                          <p className="text-green-500/50">Waiting for events...</p>
                        ) : (
                          terminalLogs.map((log, i) => (
                            <p key={i} className={`break-all ${log.includes("ERROR") ? "text-red-400" : log.includes("NEW") ? "text-cyan-400" : "text-green-500/70"}`}>
                              {log}
                            </p>
                          ))
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="bg-black/60 border-green-500/30 backdrop-blur-sm">
                    <CardHeader className="pb-2 px-4 sm:px-6">
                      <CardTitle className="flex items-center gap-2 font-mono text-green-500 text-xs sm:text-sm">
                        <Wifi className="w-3 h-3 sm:w-4 sm:h-4" />
                        RECENT_USERS
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-4 sm:px-6">
                      <div className="space-y-2 max-h-48 sm:max-h-64 overflow-y-auto">
                        {recentUsers.length === 0 ? (
                          <p className="text-xs font-mono text-green-500/50">No users found</p>
                        ) : (
                          recentUsers.map((user) => (
                            <div key={user.id} className="flex items-center gap-2 sm:gap-3 p-2 rounded bg-green-500/5 border border-green-500/10">
                              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded bg-green-500/20 flex items-center justify-center flex-shrink-0">
                                <span className="text-[10px] sm:text-xs font-mono font-bold text-green-500">
                                  {(user.display_name || user.email || "U").charAt(0).toUpperCase()}
                                </span>
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[10px] sm:text-xs font-mono text-green-500 truncate">
                                  {user.display_name || user.email || "Unknown"}
                                </p>
                                <p className="text-[8px] sm:text-[10px] font-mono text-green-500/50">
                                  {format(new Date(user.created_at), "MMM d, HH:mm")}
                                </p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="bg-black/60 border-green-500/30 backdrop-blur-sm">
                    <CardHeader className="pb-2 px-4 sm:px-6">
                      <CardTitle className="flex items-center gap-2 font-mono text-green-500 text-xs sm:text-sm">
                        <Zap className="w-3 h-3 sm:w-4 sm:h-4" />
                        SYSTEM_STATUS
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 px-4 sm:px-6">
                      {[
                        { label: "DATABASE", status: "ONLINE" },
                        { label: "REALTIME", status: "ACTIVE" },
                        { label: "STORAGE", status: "OPERATIONAL" },
                        { label: "AUTH", status: "SECURE" },
                      ].map((item) => (
                        <div key={item.label} className="flex items-center justify-between text-[10px] sm:text-xs font-mono">
                          <span className="text-green-500/70">{item.label}:</span>
                          <span className="text-green-500 flex items-center gap-1">
                            <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-green-500 animate-pulse" />
                            {item.status}
                          </span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              </div>

              {/* Complaints & Feedback Section */}
              <Card className="bg-black/60 border-orange-500/30 backdrop-blur-sm">
                <CardHeader className="pb-2 px-4 sm:px-6">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 font-mono text-orange-500 text-sm sm:text-base">
                      <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" />
                      COMPLAINTS_&_FEEDBACK
                      <span className="text-[10px] sm:text-xs bg-orange-500/20 border border-orange-500/40 rounded px-2 py-0.5">
                        {complaints.length}
                      </span>
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <div className="flex gap-1">
                        {(["all", "complaint", "feedback"] as const).map((f) => (
                          <button
                            key={f}
                            onClick={() => setComplaintsFilter(f)}
                            className={`text-[10px] sm:text-xs font-mono px-2 py-1 rounded border transition-colors ${
                              complaintsFilter === f
                                ? "bg-orange-500/20 border-orange-500 text-orange-500"
                                : "border-orange-500/20 text-orange-500/50 hover:text-orange-500/80"
                            }`}
                          >
                            {f.toUpperCase()}
                          </button>
                        ))}
                      </div>
                      <button
                        onClick={() => setComplaintsExpanded(!complaintsExpanded)}
                        className="text-orange-500/70 hover:text-orange-500"
                      >
                        {complaintsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </CardHeader>
                {complaintsExpanded && (
                  <CardContent className="px-4 sm:px-6">
                    <div className="space-y-3 max-h-96 overflow-y-auto">
                      {filteredComplaints.length === 0 ? (
                        <p className="text-xs font-mono text-orange-500/50 text-center py-4">No submissions found</p>
                      ) : (
                        filteredComplaints.map((item) => (
                          <div
                            key={item.id}
                            className={`p-3 rounded border ${
                              item.type === "complaint"
                                ? "border-red-500/30 bg-red-500/5"
                                : "border-blue-500/30 bg-blue-500/5"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <div className="flex items-center gap-2">
                                {item.type === "complaint" ? (
                                  <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                                ) : (
                                  <MessageSquare className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                                )}
                                <span className={`text-xs font-mono font-bold ${item.type === "complaint" ? "text-red-400" : "text-blue-400"}`}>
                                  {item.type.toUpperCase()}
                                </span>
                                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                                  item.status === "pending" ? "bg-yellow-500/20 text-yellow-500" : "bg-green-500/20 text-green-500"
                                }`}>
                                  {item.status.toUpperCase()}
                                </span>
                              </div>
                              <span className="text-[10px] font-mono text-green-500/50 flex-shrink-0">
                                {format(new Date(item.created_at), "MMM d, HH:mm")}
                              </span>
                            </div>
                            <h4 className="text-xs sm:text-sm font-mono text-green-500 mb-1">{item.subject}</h4>
                            <p className="text-[10px] sm:text-xs font-mono text-green-500/60 mb-2 line-clamp-2">{item.message}</p>
                            <div className="flex items-center gap-3 text-[10px] font-mono text-green-500/50">
                              <span>{item.name}</span>
                              <span>{item.email}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                )}
              </Card>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Admin;

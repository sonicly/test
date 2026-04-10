
-- Enable realtime on site_analytics and profiles (rooms already enabled)
ALTER PUBLICATION supabase_realtime ADD TABLE public.site_analytics;
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;

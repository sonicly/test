
-- Fix: Restrict site_analytics SELECT to own rows only
DROP POLICY IF EXISTS "Authenticated users can read analytics" ON public.site_analytics;

CREATE POLICY "Users can view their own analytics"
ON public.site_analytics FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

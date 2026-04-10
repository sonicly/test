
-- =============================================
-- SECURITY FIXES
-- =============================================

-- 1. Fix profiles: allow authenticated users to view all profiles (needed for room member display)
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Authenticated users can view profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (true);

-- 2. Fix rooms: restrict to authenticated users only
DROP POLICY IF EXISTS "Anyone can view active rooms" ON public.rooms;
CREATE POLICY "Authenticated users can view active rooms"
ON public.rooms FOR SELECT
TO authenticated
USING (is_active = true);

-- 3. Fix room_members: restrict to authenticated users
DROP POLICY IF EXISTS "Anyone can view room members of active rooms" ON public.room_members;
CREATE POLICY "Authenticated users can view room members"
ON public.room_members FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM rooms
  WHERE rooms.id = room_members.room_id AND rooms.is_active = true
));

-- 4. Fix user_storage: restrict self-update to only storage_used_bytes
-- We remove the permissive UPDATE and add a trigger-based approach
DROP POLICY IF EXISTS "Users can update their own storage" ON public.user_storage;
CREATE POLICY "Users can update their own storage usage"
ON public.user_storage FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Create trigger to prevent storage_limit_gb and storage_plan manipulation
CREATE OR REPLACE FUNCTION public.protect_storage_limits()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  -- Preserve the original plan and limit - users can only change storage_used_bytes
  NEW.storage_limit_gb := OLD.storage_limit_gb;
  NEW.storage_plan := OLD.storage_plan;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_storage_limits ON public.user_storage;
CREATE TRIGGER enforce_storage_limits
BEFORE UPDATE ON public.user_storage
FOR EACH ROW
EXECUTE FUNCTION public.protect_storage_limits();

-- 5. Fix site_analytics: add SELECT for authenticated users
CREATE POLICY "Authenticated users can read analytics"
ON public.site_analytics FOR SELECT
TO authenticated
USING (true);

-- 6. Fix site_analytics INSERT: enforce auth.uid() spoofing protection
DROP POLICY IF EXISTS "Anyone can insert analytics" ON public.site_analytics;
CREATE POLICY "Users can insert own analytics"
ON public.site_analytics FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- Also allow anon inserts for page views (unauthenticated visitors)
CREATE POLICY "Anon can insert analytics without user_id"
ON public.site_analytics FOR INSERT
TO anon
WITH CHECK (user_id IS NULL);

-- =============================================
-- REAL-TIME MEDIA PLAYER TABLES
-- =============================================

-- Add media_control_mode to rooms
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS media_control_mode text NOT NULL DEFAULT 'host_only';

-- Room media state: tracks what's currently playing
CREATE TABLE IF NOT EXISTS public.room_media_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  file_name text,
  file_url text,
  is_playing boolean NOT NULL DEFAULT false,
  current_time_seconds numeric NOT NULL DEFAULT 0,
  updated_by uuid,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(room_id)
);

ALTER TABLE public.room_media_state ENABLE ROW LEVEL SECURITY;

-- Members of the room can view the media state
CREATE POLICY "Room members can view media state"
ON public.room_media_state FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM rooms WHERE rooms.id = room_media_state.room_id AND rooms.is_active = true
    AND (rooms.host_id = auth.uid() OR EXISTS (
      SELECT 1 FROM room_members WHERE room_members.room_id = rooms.id AND room_members.user_id = auth.uid() AND room_members.is_active = true
    ))
  )
);

-- Host can insert/update media state
CREATE POLICY "Host can manage media state"
ON public.room_media_state FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM rooms WHERE rooms.id = room_media_state.room_id AND rooms.host_id = auth.uid())
);

CREATE POLICY "Host can update media state"
ON public.room_media_state FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM rooms WHERE rooms.id = room_media_state.room_id AND rooms.host_id = auth.uid())
  OR (
    EXISTS (
      SELECT 1 FROM rooms WHERE rooms.id = room_media_state.room_id AND rooms.media_control_mode = 'open'
      AND EXISTS (SELECT 1 FROM room_members WHERE room_members.room_id = rooms.id AND room_members.user_id = auth.uid() AND room_members.is_active = true)
    )
  )
);

CREATE POLICY "Host can delete media state"
ON public.room_media_state FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM rooms WHERE rooms.id = room_media_state.room_id AND rooms.host_id = auth.uid())
);

-- Media play requests: members request to play their media
CREATE TABLE IF NOT EXISTS public.media_play_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  file_name text NOT NULL,
  file_url text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.media_play_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view media requests in their rooms"
ON public.media_play_requests FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM rooms WHERE rooms.id = media_play_requests.room_id
    AND (rooms.host_id = auth.uid() OR EXISTS (
      SELECT 1 FROM room_members WHERE room_members.room_id = rooms.id AND room_members.user_id = auth.uid() AND room_members.is_active = true
    ))
  )
);

CREATE POLICY "Members can create media requests"
ON public.media_play_requests FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id AND
  EXISTS (
    SELECT 1 FROM room_members WHERE room_members.room_id = media_play_requests.room_id AND room_members.user_id = auth.uid() AND room_members.is_active = true
  )
);

CREATE POLICY "Host can update media requests"
ON public.media_play_requests FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM rooms WHERE rooms.id = media_play_requests.room_id AND rooms.host_id = auth.uid())
);

CREATE POLICY "Users can delete own requests"
ON public.media_play_requests FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- Enable realtime for media state
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_media_state;
ALTER PUBLICATION supabase_realtime ADD TABLE public.media_play_requests;

-- Room creation limit: max 10 active rooms per user
CREATE OR REPLACE FUNCTION public.check_active_room_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = 'public'
AS $$
DECLARE active_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO active_count FROM rooms
  WHERE host_id = NEW.host_id AND is_active = true;
  IF active_count >= 10 THEN
    RAISE EXCEPTION 'Maximum 10 active rooms per user';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_room_limit ON public.rooms;
CREATE TRIGGER enforce_room_limit
BEFORE INSERT ON public.rooms
FOR EACH ROW
EXECUTE FUNCTION public.check_active_room_limit();

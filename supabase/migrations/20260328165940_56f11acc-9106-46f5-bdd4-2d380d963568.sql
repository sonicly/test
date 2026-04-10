CREATE POLICY "Host can update members in their rooms"
ON public.room_members
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM rooms
    WHERE rooms.id = room_members.room_id
    AND rooms.host_id = auth.uid()
  )
);
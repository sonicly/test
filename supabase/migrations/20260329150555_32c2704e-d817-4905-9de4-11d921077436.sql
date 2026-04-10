
CREATE TABLE public.complaints_feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'complaint',
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.complaints_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can submit complaints/feedback"
  ON public.complaints_feedback FOR INSERT
  TO public
  WITH CHECK (true);

CREATE POLICY "Authenticated users can view their own submissions"
  ON public.complaints_feedback FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints_feedback;

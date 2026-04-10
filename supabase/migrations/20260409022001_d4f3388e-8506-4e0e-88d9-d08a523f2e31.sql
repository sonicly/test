
ALTER TABLE public.admin_auth_attempts 
ADD COLUMN IF NOT EXISTS session_token text;

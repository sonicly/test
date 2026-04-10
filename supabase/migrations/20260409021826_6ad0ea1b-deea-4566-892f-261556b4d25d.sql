
-- Enable pgcrypto for password hashing
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Hash the existing admin password (replace plaintext with bcrypt hash)
UPDATE public.admin_credentials
SET password_hash = crypt(password_hash, gen_salt('bf', 12))
WHERE admin_id = 'admin';

-- Create a secure password verification function
CREATE OR REPLACE FUNCTION public.verify_admin_password(p_admin_id text, p_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  stored_hash text;
BEGIN
  SELECT password_hash INTO stored_hash
  FROM admin_credentials
  WHERE admin_id = p_admin_id;
  
  IF stored_hash IS NULL THEN
    RETURN false;
  END IF;
  
  RETURN stored_hash = crypt(p_password, stored_hash);
END;
$$;

-- Create admin auth attempts table for rate limiting
CREATE TABLE IF NOT EXISTS public.admin_auth_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id text NOT NULL,
  attempted_at timestamp with time zone NOT NULL DEFAULT now(),
  success boolean NOT NULL DEFAULT false
);

ALTER TABLE public.admin_auth_attempts ENABLE ROW LEVEL SECURITY;

-- No direct client access to auth attempts
CREATE POLICY "No direct access to admin auth attempts"
ON public.admin_auth_attempts FOR SELECT
TO public
USING (false);

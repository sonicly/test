-- Fix default storage_limit_gb from 4 to 2 for free plan users
ALTER TABLE public.user_storage ALTER COLUMN storage_limit_gb SET DEFAULT 2;

-- Fix existing free-plan rows that have the wrong limit
UPDATE public.user_storage 
SET storage_limit_gb = 2 
WHERE storage_plan = 'free' AND storage_limit_gb != 2;
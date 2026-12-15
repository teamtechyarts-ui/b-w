-- Support multi-order / multi-pincode pickup runs (e.g. 5+ stops per driver)
ALTER TABLE public.drivers
  ALTER COLUMN max_concurrent_jobs SET DEFAULT 10;

UPDATE public.drivers
SET max_concurrent_jobs = 10
WHERE max_concurrent_jobs < 10;

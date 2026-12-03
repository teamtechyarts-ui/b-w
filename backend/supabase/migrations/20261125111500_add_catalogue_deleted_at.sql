-- Narrowly scoped migration for Bright & White permanent catalogue deletion.
-- Adds nullable deleted_at tombstones to service_categories and services while
-- preserving all existing records, is_active values, and historical order FKs.

ALTER TABLE public.service_categories
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_service_categories_active_not_deleted
  ON public.service_categories (is_active, name)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_services_active_not_deleted
  ON public.services (category_id, is_active, name)
  WHERE deleted_at IS NULL;

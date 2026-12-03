-- ============================================================================
-- BRIGHT & WHITE — 03_TARGET_SCHEMA.SQL (FOR MANUAL REVIEW — DO NOT AUTO-RUN)
-- Target Project: ifnunfozygojtuiscrmd
--
-- IMPORTANT ARCHITECTURE NOTE:
-- Live source project snvfpzjovkjjdslgmwjy has 94 public tables/views and 316
-- RPC functions (49 RPCs called directly by the NestJS backend).
--
-- RECOMMENDED FULL-SCHEMA BASELINE:
--   1. Export full live public schema from source via:
--        pg_dump --schema-only --no-owner --no-privileges --schema=public \
--          "<SOURCE_PG_URL>" > source_public_schema.sql
--   2. Review and apply source_public_schema.sql to target so all 94 tables,
--      316 RPCs, triggers, indexes, and RLS policies match live production 1:1.
--   3. Apply this file afterward (all statements are idempotent) to guarantee
--      required extensions, approved-table live columns, notification-worker
--      lease RPCs (with 42702 fix), and notifications.processing_started_at
--      are present and hardened.
-- ============================================================================

-- 1. Required extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Custom enums (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'user_role_code') THEN
    CREATE TYPE public.user_role_code AS ENUM ('admin','manager','facility_employee','driver','customer');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'notification_channel') THEN
    CREATE TYPE public.notification_channel AS ENUM ('push','sms','whatsapp','email','in_app');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'notification_priority') THEN
    CREATE TYPE public.notification_priority AS ENUM ('low','normal','high','urgent');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'notification_status') THEN
    CREATE TYPE public.notification_status AS ENUM ('queued','processing','sent','delivered','read','failed','cancelled');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'order_status') THEN
    CREATE TYPE public.order_status AS ENUM (
      'draft','pending_payment','confirmed','pickup_assigned','pickup_accepted',
      'en_route_pickup','pickup_otp_pending','picked_up','in_transit_to_facility',
      'received_at_facility','verification','processing','quality_check',
      'rework_required','ready_for_delivery','delivery_assigned','delivery_accepted',
      'en_route_delivery','delivery_otp_pending','delivered','claim_period_active',
      'completed','cancelled','pickup_failed','delivery_failed','on_hold'
    );
  END IF;
END $$;

-- 3. Core approved tables (live-source-aligned columns)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  phone text UNIQUE,
  avatar_path text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text
);

CREATE TABLE IF NOT EXISTS public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS public.profile_roles (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  PRIMARY KEY (profile_id, role_id)
);

CREATE TABLE IF NOT EXISTS public.facilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  location geography(Point,4326),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.facility_employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id uuid NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  employee_role text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (facility_id, profile_id)
);

CREATE TABLE IF NOT EXISTS public.drivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_available boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  max_concurrent_jobs integer NOT NULL DEFAULT 5 CHECK (max_concurrent_jobs > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_online boolean NOT NULL DEFAULT false,
  current_battery_level integer,
  heading numeric,
  speed_kmh numeric,
  last_location_updated_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid REFERENCES public.service_categories(id),
  name text NOT NULL,
  description text,
  pricing_unit text NOT NULL DEFAULT 'item',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.service_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  facility_id uuid REFERENCES public.facilities(id) ON DELETE CASCADE,
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  UNIQUE (service_id, facility_id, effective_from)
);

CREATE TABLE IF NOT EXISTS public.packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  monthly_price numeric(12,2) NOT NULL CHECK (monthly_price >= 0),
  is_active boolean NOT NULL DEFAULT true,
  price numeric(12,2) DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.package_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid NOT NULL REFERENCES public.packages(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  usage_limit integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (package_id, service_id)
);

CREATE TABLE IF NOT EXISTS public.package_service_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid NOT NULL REFERENCES public.packages(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id),
  usage_limit integer NOT NULL CHECK (usage_limit >= 0),
  UNIQUE (package_id, service_id)
);

-- 4. Runtime configuration & notification-worker empty schema objects
CREATE TABLE IF NOT EXISTS public.checkout_pricing_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_delivery_fee numeric(12,2) NOT NULL DEFAULT 0,
  free_delivery_threshold numeric(12,2) NOT NULL DEFAULT 0,
  gst_rate_percent numeric(5,2) NOT NULL DEFAULT 0,
  effective_from timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id),
  minimum_order_amount numeric(12,2) NOT NULL DEFAULT 199
);

CREATE TABLE IF NOT EXISTS public.order_status_transitions (
  from_status public.order_status NOT NULL,
  to_status public.order_status NOT NULL,
  PRIMARY KEY (from_status, to_status)
);

CREATE TABLE IF NOT EXISTS public.app_version_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL UNIQUE,
  min_supported_version text NOT NULL DEFAULT '1.0.0',
  latest_version text NOT NULL DEFAULT '1.0.0',
  is_force_update boolean NOT NULL DEFAULT false,
  store_url text,
  update_title text DEFAULT 'Update Available',
  update_message text DEFAULT 'A new version of Bright & White is available with performance enhancements and bug fixes.',
  is_maintenance_mode boolean NOT NULL DEFAULT false,
  maintenance_message text DEFAULT 'Bright & White is currently undergoing brief scheduled maintenance. Please check back shortly.',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.system_configurations (
  config_key text PRIMARY KEY,
  config_value jsonb NOT NULL,
  is_secret boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes on approved tables
CREATE INDEX IF NOT EXISTS idx_facilities_location_gist ON public.facilities USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_service_categories_active_not_deleted ON public.service_categories (is_active, name) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_services_active_not_deleted ON public.services (category_id, is_active, name) WHERE deleted_at IS NULL;

-- RBAC helper functions & RLS enablement on approved tables
CREATE OR REPLACE FUNCTION public.has_role(required_role public.user_role_code)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profile_roles pr
    JOIN public.roles r ON r.id = pr.role_id
    WHERE pr.profile_id = auth.uid()
      AND r.code::text = required_role::text
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('admin');
$$;

CREATE OR REPLACE FUNCTION public.is_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('manager');
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('admin') OR public.has_role('manager');
$$;

REVOKE ALL ON FUNCTION public.has_role(public.user_role_code) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin_or_manager() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(public.user_role_code) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_manager() TO authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    COALESCE(NEW.phone, NEW.raw_user_meta_data ->> 'phone'),
    CASE WHEN NEW.raw_user_meta_data ->> 'bw_staff_provisioning' = 'true'
      THEN false ELSE true END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_service_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkout_pricing_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_version_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_configurations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.worker_leases (
  lease_name text PRIMARY KEY CHECK (length(trim(lease_name)) BETWEEN 1 AND 120),
  holder_id uuid NOT NULL,
  leased_until timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_worker_leases_leased_until
  ON public.worker_leases (leased_until);

ALTER TABLE public.worker_leases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.worker_leases FROM PUBLIC, anon, authenticated;

-- 5. Notification worker lease RPCs (includes 42702 ambiguity fix)
CREATE OR REPLACE FUNCTION public.acquire_or_renew_worker_lease(
  p_lease_name text,
  p_holder_id uuid,
  p_ttl_seconds integer DEFAULT 360
)
RETURNS TABLE (
  lease_name text,
  holder_id uuid,
  leased_until timestamptz,
  updated_at timestamptz,
  acquired boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_now timestamptz := NOW();
  v_ttl integer := GREATEST(30, LEAST(COALESCE(p_ttl_seconds, 360), 3600));
  v_expires_at timestamptz := v_now + make_interval(secs => v_ttl);
BEGIN
  IF p_lease_name IS NULL OR length(trim(p_lease_name)) = 0 OR length(trim(p_lease_name)) > 120 THEN
    RAISE EXCEPTION 'Invalid lease name' USING ERRCODE = '22023';
  END IF;
  IF p_holder_id IS NULL THEN
    RAISE EXCEPTION 'Holder ID is required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.worker_leases AS wl (lease_name, holder_id, leased_until, updated_at)
  VALUES (trim(p_lease_name), p_holder_id, v_expires_at, v_now)
  ON CONFLICT ON CONSTRAINT worker_leases_pkey DO UPDATE
    SET holder_id = EXCLUDED.holder_id,
        leased_until = EXCLUDED.leased_until,
        updated_at = v_now
    WHERE wl.holder_id = EXCLUDED.holder_id
       OR wl.leased_until <= v_now;

  RETURN QUERY
  SELECT
    wl.lease_name,
    wl.holder_id,
    wl.leased_until,
    wl.updated_at,
    (wl.holder_id = p_holder_id AND wl.leased_until > v_now) AS acquired
  FROM public.worker_leases wl
  WHERE wl.lease_name = trim(p_lease_name);
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_worker_lease(
  p_lease_name text,
  p_holder_id uuid
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.worker_leases wl
    WHERE wl.lease_name = trim(p_lease_name)
      AND wl.holder_id = p_holder_id
      AND wl.leased_until > NOW()
  );
$$;

CREATE OR REPLACE FUNCTION public.release_worker_lease(
  p_lease_name text,
  p_holder_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_released_name text;
BEGIN
  UPDATE public.worker_leases wl
  SET leased_until = NOW(),
      updated_at = NOW()
  WHERE wl.lease_name = trim(p_lease_name)
    AND wl.holder_id = p_holder_id
  RETURNING wl.lease_name INTO v_released_name;

  RETURN v_released_name IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.acquire_or_renew_worker_lease(text, uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verify_worker_lease(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_worker_lease(text, uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.acquire_or_renew_worker_lease(text, uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.verify_worker_lease(text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_worker_lease(text, uuid) TO service_role;

-- 6. Ensure notifications.processing_started_at & partial index exist if notifications table is present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'notifications'
  ) THEN
    ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS processing_started_at timestamptz NULL;
    CREATE INDEX IF NOT EXISTS idx_notifications_stale_processing
      ON public.notifications (processing_started_at)
      WHERE status = 'processing' AND processing_started_at IS NOT NULL;
  END IF;
END $$;

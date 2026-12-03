-- ============================================================================
-- BRIGHT & WHITE — PHASE 3C.4: MISSING ADMIN SCHEMA & COLUMN CORRECTIONS
-- Target Project: ifnunfozygojtuiscrmd (https://ifnunfozygojtuiscrmd.supabase.co)
-- Source Evidence: snvfpzjovkjjdslgmwjy (live OpenAPI + backend/supabase/migrations/)
--
-- PURPOSE:
--   1. Add 3 missing columns on existing target tables (facilities.latitude,
--      facilities.longitude, facility_employees.employee_role) without backfilling
--      or modifying existing records.
--   2. Create 12 missing EMPTY growth, package, and audit tables in FK-safe order.
--   3. Enable RLS, add baseline admin policies (public.is_admin_or_manager()),
--      revoke anon privileges, create key indexes, and reload PostgREST schema.
--
-- STRICT SAFETY GUARANTEES:
--   - SCHEMA-ONLY: Zero INSERT/UPDATE/DELETE/TRUNCATE/DROP statements.
--   - Zero operational data migrated (all 12 created tables remain empty: 0 rows).
--   - Zero coordinate backfill on facilities.
--   - Zero modifications to auth.* or storage.* internal schemas.
--   - Zero grants to anon; RLS enabled on all 12 new tables.
--   - REVIEW AND EXECUTE MANUALLY in Target (ifnunfozygojtuiscrmd) SQL Editor.
-- ============================================================================

-- 1. Existing Table Column Corrections (safe, idempotent, no data backfill)
ALTER TABLE public.facilities
  ADD COLUMN IF NOT EXISTS latitude numeric(10,7),
  ADD COLUMN IF NOT EXISTS longitude numeric(10,7);

-- Source proves facility_employees.employee_role is text NOT NULL (no default).
-- Guarded migration:
--   - If missing: abort if existing rows are present; otherwise add text NOT NULL with no default.
--   - If already present: validate exact type=text, NOT NULL, and default IS NULL; abort on mismatch.
DO $$
DECLARE
  v_pg_type text;
  v_not_null boolean;
  v_default text;
  v_row_count bigint;
BEGIN
  SELECT
    format_type(a.atttypid, a.atttypmod),
    a.attnotnull,
    pg_get_expr(ad.adbin, ad.adrelid)
  INTO v_pg_type, v_not_null, v_default
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
  WHERE n.nspname = 'public'
    AND c.relname = 'facility_employees'
    AND c.relkind = 'r'
    AND a.attname = 'employee_role'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  IF NOT FOUND THEN
    SELECT COUNT(*) INTO v_row_count FROM public.facility_employees;
    IF v_row_count > 0 THEN
      RAISE EXCEPTION 'Cannot add NOT NULL column public.facility_employees.employee_role without a default because % existing row(s) are present. Resolve manually without fabricating roles.', v_row_count;
    END IF;
    ALTER TABLE public.facility_employees ADD COLUMN employee_role text NOT NULL;
  ELSE
    IF v_pg_type IS DISTINCT FROM 'text'
       OR v_not_null IS DISTINCT FROM true
       OR v_default IS NOT NULL THEN
      RAISE EXCEPTION 'Existing column public.facility_employees.employee_role has incompatible definition (type=%, not_null=%, default=%). Expected: text NOT NULL with no default. Resolve manually without modifying or backfilling existing records.',
        v_pg_type, v_not_null, COALESCE(v_default, '<NULL>');
    END IF;
  END IF;
END $$;

-- 2. Missing Growth, Package & Audit Tables (12 empty tables, FK-ordered)

CREATE TABLE IF NOT EXISTS public.offers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text,
  name text NOT NULL,
  discount_type text NOT NULL,
  discount_value numeric NOT NULL,
  minimum_order_amount numeric NOT NULL DEFAULT 0,
  starts_at timestamptz,
  expires_at timestamptz,
  usage_limit integer,
  is_active boolean NOT NULL DEFAULT true,
  coupon_code text,
  maximum_discount numeric,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.offer_redemptions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  offer_id uuid NOT NULL REFERENCES public.offers(id),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  customer_id uuid NOT NULL REFERENCES public.customers(id),
  coupon_code text NOT NULL,
  discount_amount numeric NOT NULL,
  offer_snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reversed_at timestamptz,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.package_subscriptions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id),
  package_id uuid NOT NULL REFERENCES public.packages(id),
  status text NOT NULL DEFAULT 'active',
  auto_renew boolean NOT NULL DEFAULT false,
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  started_at timestamptz DEFAULT now(),
  amount numeric,
  payment_provider text,
  payment_reference text,
  paid_at timestamptz,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.package_usage (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.package_subscriptions(id),
  service_id uuid NOT NULL REFERENCES public.services(id),
  order_id uuid REFERENCES public.orders(id),
  usage_quantity integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  customer_id uuid REFERENCES public.customers(id),
  package_service_id uuid REFERENCES public.package_services(id),
  reversed_at timestamptz,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.referrals (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  referrer_customer_id uuid NOT NULL REFERENCES public.customers(id),
  referred_customer_id uuid NOT NULL REFERENCES public.customers(id),
  referral_code text,
  reward_status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  status text,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.loyalty_point_transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id),
  points integer NOT NULL,
  transaction_type text NOT NULL,
  reason text,
  reference_type text,
  reference_id uuid,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.admin_growth_settings (
  id boolean NOT NULL DEFAULT true,
  referral_enabled boolean NOT NULL DEFAULT true,
  referral_reward_points integer NOT NULL DEFAULT 0,
  loyalty_earn_points_per_rupee numeric NOT NULL DEFAULT 0.01,
  loyalty_points_per_rupee integer NOT NULL DEFAULT 10,
  loyalty_minimum_redemption_rupees numeric NOT NULL DEFAULT 100,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.admin_catalogue_audit (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id),
  action text NOT NULL,
  entity_id uuid NOT NULL,
  before_value jsonb,
  after_value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.admin_growth_audit (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  before_value jsonb,
  after_value jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.admin_staff_action_audit (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id),
  target_profile_id uuid NOT NULL REFERENCES public.profiles(id),
  action text NOT NULL,
  detail jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.financial_audit_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_profile_id uuid REFERENCES public.profiles(id),
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  amount numeric,
  metadata jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.admin_activity_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES public.profiles(id),
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  actor_profile_id uuid REFERENCES public.profiles(id),
  metadata jsonb NOT NULL,
  PRIMARY KEY (id)
);

-- 3. Key Indexes (verified columns only, idempotent)
CREATE INDEX IF NOT EXISTS idx_offers_active_name ON public.offers (is_active, name);
CREATE INDEX IF NOT EXISTS idx_offer_redemptions_offer_created ON public.offer_redemptions (offer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offer_redemptions_order ON public.offer_redemptions (order_id);
CREATE INDEX IF NOT EXISTS idx_package_subscriptions_pkg_started ON public.package_subscriptions (package_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_package_subscriptions_paid_at ON public.package_subscriptions (paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_package_usage_sub_created ON public.package_usage (subscription_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_referrals_created ON public.referrals (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_loyalty_point_tx_customer_created ON public.loyalty_point_transactions (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_catalogue_audit_created ON public.admin_catalogue_audit (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_growth_audit_created ON public.admin_growth_audit (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_staff_action_audit_target_created ON public.admin_staff_action_audit (target_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_audit_logs_created ON public.financial_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_created ON public.admin_activity_logs (created_at DESC);

-- 4. Enable Row Level Security (RLS) on All 12 New Tables
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_point_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_growth_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_catalogue_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_growth_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_staff_action_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;

-- 5. Baseline Admin RLS Policies (idempotent; uses verified public.is_admin_or_manager())
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'offers',
    'offer_redemptions',
    'package_subscriptions',
    'package_usage',
    'referrals',
    'loyalty_point_transactions',
    'admin_growth_settings',
    'admin_catalogue_audit',
    'admin_growth_audit',
    'admin_staff_action_audit',
    'financial_audit_logs',
    'admin_activity_logs'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'admin_manage_' || tbl
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_admin_or_manager()) WITH CHECK (public.is_admin_or_manager())',
        'admin_manage_' || tbl,
        tbl
      );
    END IF;
  END LOOP;
END $$;

-- 6. Revoke Anonymous Privileges on All 12 New Tables
REVOKE ALL PRIVILEGES ON TABLE
  public.offers,
  public.offer_redemptions,
  public.package_subscriptions,
  public.package_usage,
  public.referrals,
  public.loyalty_point_transactions,
  public.admin_growth_settings,
  public.admin_catalogue_audit,
  public.admin_growth_audit,
  public.admin_staff_action_audit,
  public.financial_audit_logs,
  public.admin_activity_logs
FROM anon;

-- 7. Reload PostgREST Schema Cache
NOTIFY pgrst, 'reload schema';

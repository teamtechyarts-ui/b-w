-- ============================================================================
-- BRIGHT & WHITE — PHASE 3C.3: OPERATIONAL SCHEMA & ANALYTICS VIEWS MIGRATION
-- Target Project: ifnunfozygojtuiscrmd (https://ifnunfozygojtuiscrmd.supabase.co)
-- Source Baseline: snvfpzjovkjjdslgmwjy (live OpenAPI + backend/supabase/migrations/)
--
-- PURPOSE:
--   Provision the missing EMPTY operational tables (24 tables), required
--   enum types (7 enums), RLS enablement + policies, indexes, and the
--   5 admin analytics views so the Admin Dashboard, Issues, Facilities,
--   Assignments, and Notification Dispatch endpoints work against the new DB.
--
-- STRICT SAFETY GUARANTEES:
--   - SCHEMA-ONLY: Zero INSERT/COPY/DELETE/TRUNCATE/DROP statements.
--   - Zero operational data migrated (all created tables remain empty: 0 rows).
--   - Zero modifications to auth.* or storage.* internal schemas.
--   - Idempotent: uses IF NOT EXISTS / CREATE OR REPLACE VIEW.
--   - RLS ENABLED on every created table with explicit admin/service policies.
--   - REVIEW AND EXECUTE MANUALLY in Target (ifnunfozygojtuiscrmd) SQL Editor.
-- ============================================================================

-- 1. Required Extensions (idempotent)
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Missing Operational Enum Types (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'assignment_status') THEN
    CREATE TYPE public.assignment_status AS ENUM ('assigned', 'accepted', 'rejected', 'en_route', 'arrived', 'completed', 'cancelled', 'expired', 'reassignment_required');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'assignment_type') THEN
    CREATE TYPE public.assignment_type AS ENUM ('pickup', 'delivery', 'facility_return', 'nearby_pickup');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'facility_operation_status') THEN
    CREATE TYPE public.facility_operation_status AS ENUM ('received', 'verification', 'washing', 'drying', 'ironing', 'folding', 'packaging', 'quality_check', 'rework_required', 'ready_for_delivery');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'machine_status') THEN
    CREATE TYPE public.machine_status AS ENUM ('active', 'idle', 'running', 'maintenance', 'out_of_service');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'payment_method') THEN
    CREATE TYPE public.payment_method AS ENUM ('razorpay', 'cash_on_delivery', 'package_credit', 'loyalty_points');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'payment_status') THEN
    CREATE TYPE public.payment_status AS ENUM ('pending', 'authorized', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'refund_status') THEN
    CREATE TYPE public.refund_status AS ENUM ('requested', 'under_review', 'approved', 'rejected', 'processing', 'completed', 'failed');
  END IF;
END $$;

-- 3. Missing Operational Empty Tables (FK-ordered, live-source-aligned columns)

CREATE TABLE IF NOT EXISTS public.customers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  referral_code text NOT NULL,
  loyalty_balance integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id),
  label text,
  address_line1 text NOT NULL,
  address_line2 text,
  city text,
  state text,
  postal_code text,
  latitude numeric,
  longitude numeric,
  location public.geography(Point,4326),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_number text NOT NULL,
  customer_id uuid NOT NULL REFERENCES public.customers(id),
  facility_id uuid REFERENCES public.facilities(id),
  current_status public.order_status NOT NULL DEFAULT 'draft',
  pickup_address_id uuid REFERENCES public.customer_addresses(id),
  delivery_address_id uuid REFERENCES public.customer_addresses(id),
  subtotal numeric NOT NULL DEFAULT 0,
  discount_amount numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL DEFAULT 0,
  payment_method public.payment_method,
  claim_deadline_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  currency text NOT NULL DEFAULT 'INR',
  pickup_scheduled_at timestamptz,
  pickup_slot_label text,
  pickup_delivery_charge numeric NOT NULL DEFAULT 0,
  taxable_amount numeric NOT NULL DEFAULT 0,
  gst_rate numeric NOT NULL DEFAULT 0,
  gst_amount numeric NOT NULL DEFAULT 0,
  terms_accepted boolean NOT NULL DEFAULT false,
  terms_accepted_at timestamptz,
  terms_version text,
  loyalty_points_redeemed integer NOT NULL DEFAULT 0,
  idempotency_key uuid,
  idempotency_request_hash text,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.driver_assignments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  assignment_type public.assignment_type NOT NULL,
  status public.assignment_status NOT NULL DEFAULT 'assigned',
  assignment_score numeric,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  completed_at timestamptz,
  rejection_reason text,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.admin_assignment_audit (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  previous_assignment_id uuid REFERENCES public.driver_assignments(id),
  new_assignment_id uuid NOT NULL REFERENCES public.driver_assignments(id),
  action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  service_id uuid REFERENCES public.services(id),
  item_name text NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  weight_kg numeric,
  unit_price numeric NOT NULL DEFAULT 0,
  line_total numeric NOT NULL DEFAULT 0,
  customer_notes text,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.customer_order_claims (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  customer_id uuid NOT NULL REFERENCES public.customers(id),
  order_item_id uuid REFERENCES public.order_items(id),
  submitted_by uuid NOT NULL REFERENCES public.profiles(id),
  client_request_id uuid NOT NULL,
  claim_type text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'submitted',
  resolution_notes text,
  reviewed_by uuid REFERENCES public.profiles(id),
  reviewed_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.payment_orders (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  provider text NOT NULL,
  provider_order_id text NOT NULL,
  provider_payment_id text,
  amount numeric NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'created',
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.orders(id),
  provider text,
  provider_order_id text,
  provider_payment_id text,
  amount numeric NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'pending',
  provider_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  payment_order_id uuid REFERENCES public.payment_orders(id),
  transaction_type text,
  provider_reference text,
  processed_at timestamptz,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.refund_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  payment_transaction_id uuid REFERENCES public.payment_transactions(id),
  requested_by uuid REFERENCES public.profiles(id),
  amount numeric NOT NULL,
  reason text,
  status public.refund_status NOT NULL DEFAULT 'requested',
  approved_by uuid REFERENCES public.profiles(id),
  approved_at timestamptz,
  provider_refund_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  payment_order_id uuid REFERENCES public.payment_orders(id),
  processed_at timestamptz,
  is_cancellation_refund boolean NOT NULL DEFAULT false,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.admin_issue_decision_audit (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  claim_id uuid REFERENCES public.customer_order_claims(id),
  refund_id uuid REFERENCES public.refund_requests(id),
  action text NOT NULL,
  notes text NOT NULL,
  before_status text,
  after_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.customer_claim_photos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  claim_id uuid NOT NULL REFERENCES public.customer_order_claims(id),
  storage_path text NOT NULL,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.device_tokens (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  push_token text NOT NULL,
  platform text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  app_version text,
  bundle_id text,
  push_provider text DEFAULT 'fcm',
  last_ip text,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.driver_trip_locations (
  assignment_id uuid NOT NULL REFERENCES public.driver_assignments(id),
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  latitude numeric NOT NULL,
  longitude numeric NOT NULL,
  accuracy_m numeric,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (assignment_id)
);

CREATE TABLE IF NOT EXISTS public.facility_machines (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  facility_id uuid NOT NULL REFERENCES public.facilities(id),
  machine_name text NOT NULL,
  machine_type text NOT NULL,
  capacity_kg numeric,
  status public.machine_status NOT NULL DEFAULT 'active',
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.facility_order_operations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  facility_id uuid REFERENCES public.facilities(id),
  current_status public.facility_operation_status NOT NULL DEFAULT 'received',
  received_at timestamptz,
  ready_for_delivery_at timestamptz,
  operation_type text,
  performed_by uuid REFERENCES public.profiles(id),
  machine_id uuid REFERENCES public.facility_machines(id),
  started_at timestamptz,
  completed_at timestamptz,
  notes text,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.garment_inspections (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  operation_id uuid REFERENCES public.facility_order_operations(id),
  order_item_id uuid REFERENCES public.order_items(id),
  counted_quantity integer NOT NULL DEFAULT 0,
  weight_kg numeric,
  condition_notes text,
  verified_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  order_id uuid REFERENCES public.orders(id),
  inspected_by uuid REFERENCES public.profiles(id),
  item_count integer,
  inspection_status text,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.facility_intake_discrepancies (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  order_item_id uuid NOT NULL REFERENCES public.order_items(id),
  inspection_id uuid NOT NULL REFERENCES public.garment_inspections(id),
  kind text NOT NULL,
  expected_quantity integer NOT NULL,
  counted_quantity integer NOT NULL,
  expected_weight_kg numeric,
  measured_weight_kg numeric,
  notes text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_by uuid REFERENCES public.profiles(id),
  resolved_at timestamptz,
  resolution_notes text,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.facility_packings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  facility_id uuid NOT NULL REFERENCES public.facilities(id),
  packaging_operation_id uuid NOT NULL REFERENCES public.facility_order_operations(id),
  cycle_number integer NOT NULL,
  parcel_id text NOT NULL,
  packed_by uuid NOT NULL REFERENCES public.profiles(id),
  packed_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
  notes text,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.facility_qc_decisions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  operation_id uuid NOT NULL REFERENCES public.facility_order_operations(id),
  cycle_number integer NOT NULL,
  approved boolean NOT NULL,
  rewash_required boolean NOT NULL,
  defect_code text,
  reason text,
  affected_item_ids uuid[] NOT NULL,
  decided_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.facility_service_pincodes (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  facility_id uuid NOT NULL REFERENCES public.facilities(id),
  pincode text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.notification_delivery_attempts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.notifications(id),
  attempt_number integer NOT NULL DEFAULT 1,
  provider_response jsonb,
  status public.notification_status NOT NULL DEFAULT 'queued',
  attempted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  from_status public.order_status,
  to_status public.order_status NOT NULL,
  changed_by uuid REFERENCES public.profiles(id),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  external_event_id text NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  processed_at timestamptz,
  processing_status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  provider_event_id text,
  processing_started_at timestamptz,
  signature_verified boolean DEFAULT false,
  execution_error text,
  PRIMARY KEY (id)
);

-- 4. Key Indexes for Operational Queries (idempotent)
CREATE INDEX IF NOT EXISTS idx_orders_facility_status ON public.orders (facility_id, current_status);
CREATE INDEX IF NOT EXISTS idx_orders_customer_created ON public.orders (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_updated ON public.orders (current_status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_driver_assignments_order_status ON public.driver_assignments (order_id, status);
CREATE INDEX IF NOT EXISTS idx_driver_assignments_driver_status ON public.driver_assignments (driver_id, status);
CREATE INDEX IF NOT EXISTS idx_customer_order_claims_order ON public.customer_order_claims (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refund_requests_created ON public.refund_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_facility_order_ops_order ON public.facility_order_operations (order_id, facility_id);
CREATE INDEX IF NOT EXISTS idx_facility_machines_facility ON public.facility_machines (facility_id, status);
CREATE INDEX IF NOT EXISTS idx_device_tokens_profile_active ON public.device_tokens (profile_id, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS idx_device_tokens_push_token_uidx ON public.device_tokens (push_token);
CREATE INDEX IF NOT EXISTS idx_notif_delivery_attempts_notif ON public.notification_delivery_attempts (notification_id, attempted_at DESC);

-- 5. Enable Row Level Security (RLS) on All Created Operational Tables

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_assignment_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_order_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_issue_decision_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_claim_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_trip_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_order_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.garment_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_intake_discrepancies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_packings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_qc_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_service_pincodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_delivery_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

-- 6. Baseline Admin RLS Policies (idempotent; service_role retains full server access)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'customers',
    'customer_addresses',
    'orders',
    'driver_assignments',
    'admin_assignment_audit',
    'order_items',
    'customer_order_claims',
    'payment_orders',
    'payment_transactions',
    'refund_requests',
    'admin_issue_decision_audit',
    'customer_claim_photos',
    'device_tokens',
    'driver_trip_locations',
    'facility_machines',
    'facility_order_operations',
    'garment_inspections',
    'facility_intake_discrepancies',
    'facility_packings',
    'facility_qc_decisions',
    'facility_service_pincodes',
    'notification_delivery_attempts',
    'order_status_history',
    'payment_webhook_events'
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

-- 7. Five Admin Analytics Views (exact definitions from source migrations)

-- Source reference: backend/supabase/migrations/20260908025252_create_admin_analytics_views.sql
CREATE OR REPLACE VIEW public.admin_revenue_analytics AS
SELECT
    DATE(o.created_at) AS order_date,

    COUNT(DISTINCT o.id) AS total_orders,

    COALESCE(
        SUM(
            CASE
                WHEN o.current_status NOT IN ('cancelled', 'draft')
                THEN o.total_amount
                ELSE 0
            END
        ),
        0
    ) AS gross_revenue,

    COALESCE(
        SUM(
            CASE
                WHEN o.current_status = 'completed'
                THEN o.total_amount
                ELSE 0
            END
        ),
        0
    ) AS completed_revenue,

    COUNT(
        CASE
            WHEN o.current_status = 'cancelled'
            THEN 1
        END
    ) AS cancelled_orders

FROM public.orders o

GROUP BY DATE(o.created_at);

-- Source reference: backend/supabase/migrations/20260908025252_create_admin_analytics_views.sql
CREATE OR REPLACE VIEW public.admin_order_analytics AS
SELECT
    o.current_status,

    COUNT(*) AS order_count,

    COALESCE(
        SUM(o.total_amount),
        0
    ) AS total_order_value,

    COALESCE(
        AVG(o.total_amount),
        0
    ) AS average_order_value,

    MIN(o.created_at) AS first_order_at,

    MAX(o.created_at) AS latest_order_at

FROM public.orders o

GROUP BY o.current_status;

-- Source reference: backend/supabase/migrations/20260908025252_create_admin_analytics_views.sql
CREATE OR REPLACE VIEW public.admin_driver_performance AS
SELECT
    d.id AS driver_id,

    p.full_name AS driver_name,

    d.is_active,

    d.is_available,

    d.max_concurrent_jobs,

    COUNT(da.id) AS total_assignments,

    COUNT(
        CASE
            WHEN da.status = 'completed'
            THEN 1
        END
    ) AS completed_assignments,

    COUNT(
        CASE
            WHEN da.status = 'rejected'
            THEN 1
        END
    ) AS rejected_assignments,

    MAX(da.completed_at) AS last_completed_at

FROM public.drivers d

LEFT JOIN public.profiles p
    ON p.id = d.profile_id

LEFT JOIN public.driver_assignments da
    ON da.driver_id = d.id

GROUP BY
    d.id,
    p.full_name,
    d.is_active,
    d.is_available,
    d.max_concurrent_jobs;

-- Source reference: backend/supabase/migrations/20260908025252_create_admin_analytics_views.sql
CREATE OR REPLACE VIEW public.admin_facility_performance AS
SELECT
    f.id AS facility_id,

    f.name AS facility_name,

    f.is_active,

    COUNT(DISTINCT o.id) AS total_orders,

    COUNT(
        CASE
            WHEN o.current_status = 'completed'
            THEN 1
        END
    ) AS completed_orders,

    COUNT(
        CASE
            WHEN o.current_status IN (
                'processing',
                'verification',
                'quality_check'
            )
            THEN 1
        END
    ) AS active_processing_orders,

    COUNT(
        CASE
            WHEN o.current_status = 'ready_for_delivery'
            THEN 1
        END
    ) AS ready_for_delivery_orders

FROM public.facilities f

LEFT JOIN public.orders o
    ON o.facility_id = f.id

GROUP BY
    f.id,
    f.name,
    f.is_active;

-- Source reference: backend/supabase/migrations/20260908172541_step_6f_b_profile_employee_status_integrity.sql
CREATE OR REPLACE VIEW public.admin_machine_utilization AS
SELECT
    fm.id AS machine_id,
    fm.machine_name,
    fm.machine_type,
    fm.capacity_kg,
    fm.status AS machine_status,

    f.id AS facility_id,
    f.name AS facility_name,

    COUNT(foo.id) AS total_operations,

    COUNT(
        CASE
            WHEN foo.completed_at IS NOT NULL THEN 1
        END
    ) AS completed_operations,

    MAX(foo.completed_at) AS last_completed_at,
    MAX(foo.started_at) AS last_started_at

FROM public.facility_machines fm

JOIN public.facilities f
    ON f.id = fm.facility_id

LEFT JOIN public.facility_order_operations foo
    ON foo.machine_id = fm.id

GROUP BY
    fm.id,
    fm.machine_name,
    fm.machine_type,
    fm.capacity_kg,
    fm.status,
    f.id,
    f.name;

-- 7B. Enforce security_invoker = true on all five analytics views
ALTER VIEW public.admin_revenue_analytics
SET (security_invoker = true);

ALTER VIEW public.admin_order_analytics
SET (security_invoker = true);

ALTER VIEW public.admin_driver_performance
SET (security_invoker = true);

ALTER VIEW public.admin_facility_performance
SET (security_invoker = true);

ALTER VIEW public.admin_machine_utilization
SET (security_invoker = true);

-- 7C. Revoke anonymous privileges on all five admin analytics views
REVOKE ALL PRIVILEGES ON TABLE
  public.admin_revenue_analytics,
  public.admin_order_analytics,
  public.admin_driver_performance,
  public.admin_facility_performance,
  public.admin_machine_utilization
FROM anon;

-- 8. Reload PostgREST Schema Cache
NOTIFY pgrst, 'reload schema';

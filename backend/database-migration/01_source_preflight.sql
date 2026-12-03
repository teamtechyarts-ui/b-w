-- ============================================================================
-- BRIGHT & WHITE — 01_SOURCE_PREFLIGHT.SQL (STRICTLY READ-ONLY)
-- Run in SOURCE Supabase project: snvfpzjovkjjdslgmwjy
-- Verify exact source counts, FK integrity, Auth metadata, and worker RPCs
-- before exporting any data.
-- ============================================================================

-- 1. Source Auth & profile parity (aggregate only, zero PII)
SELECT
  (SELECT COUNT(*) FROM auth.users) AS auth_users,
  (SELECT COUNT(*) FROM auth.identities) AS auth_identities,
  (SELECT COUNT(*) FROM public.profiles) AS profiles,
  (SELECT COUNT(*) FROM public.profiles p JOIN auth.users u ON u.id = p.id) AS matched_profiles,
  (SELECT MAX(version) FROM auth.schema_migrations) AS latest_auth_migration;

-- 2. Approved reference & runtime-config table counts
SELECT 'roles' AS table_name, COUNT(*) AS row_count FROM public.roles
UNION ALL SELECT 'permissions', COUNT(*) FROM public.permissions
UNION ALL SELECT 'role_permissions', COUNT(*) FROM public.role_permissions
UNION ALL SELECT 'profiles', COUNT(*) FROM public.profiles
UNION ALL SELECT 'profile_roles', COUNT(*) FROM public.profile_roles
UNION ALL SELECT 'facilities', COUNT(*) FROM public.facilities
UNION ALL SELECT 'facility_employees', COUNT(*) FROM public.facility_employees
UNION ALL SELECT 'drivers', COUNT(*) FROM public.drivers
UNION ALL SELECT 'service_categories', COUNT(*) FROM public.service_categories
UNION ALL SELECT 'services', COUNT(*) FROM public.services
UNION ALL SELECT 'service_prices', COUNT(*) FROM public.service_prices
UNION ALL SELECT 'packages', COUNT(*) FROM public.packages
UNION ALL SELECT 'package_services', COUNT(*) FROM public.package_services
UNION ALL SELECT 'package_service_limits', COUNT(*) FROM public.package_service_limits
UNION ALL SELECT 'checkout_pricing_policies', COUNT(*) FROM public.checkout_pricing_policies
UNION ALL SELECT 'order_status_transitions', COUNT(*) FROM public.order_status_transitions
ORDER BY table_name;

-- 3. Verify notification-worker 42702 fix & processing_started_at on source
SELECT
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'processing_started_at'
  ) AS has_processing_started_at,
  EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'acquire_or_renew_worker_lease'
      AND pg_get_functiondef(p.oid) LIKE '%ON CONFLICT ON CONSTRAINT worker_leases_pkey%'
  ) AS has_42702_lease_fix;

-- 4. Verify installed extensions on source
SELECT extname, extversion FROM pg_extension ORDER BY extname;

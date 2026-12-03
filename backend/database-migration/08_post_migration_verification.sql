-- ============================================================================
-- BRIGHT & WHITE — 08_POST_MIGRATION_VERIFICATION.SQL (STRICTLY READ-ONLY)
-- Run in TARGET Supabase project: ifnunfozygojtuiscrmd AFTER migration import.
-- ============================================================================

-- 1. Verify exact row counts on all approved & runtime-config tables
SELECT 'auth.users' AS table_name, COUNT(*) AS target_count, 54 AS expected_source_count FROM auth.users
UNION ALL SELECT 'public.profiles', COUNT(*), 54 FROM public.profiles
UNION ALL SELECT 'public.roles', COUNT(*), 5 FROM public.roles
UNION ALL SELECT 'public.permissions', COUNT(*), 8 FROM public.permissions
UNION ALL SELECT 'public.role_permissions', COUNT(*), 0 FROM public.role_permissions
UNION ALL SELECT 'public.profile_roles', COUNT(*), 24 FROM public.profile_roles
UNION ALL SELECT 'public.facilities', COUNT(*), 1 FROM public.facilities
UNION ALL SELECT 'public.facility_employees', COUNT(*), 1 FROM public.facility_employees
UNION ALL SELECT 'public.drivers', COUNT(*), 5 FROM public.drivers
UNION ALL SELECT 'public.service_categories', COUNT(*), 14 FROM public.service_categories
UNION ALL SELECT 'public.services', COUNT(*), 137 FROM public.services
UNION ALL SELECT 'public.service_prices', COUNT(*), 266 FROM public.service_prices
UNION ALL SELECT 'public.packages', COUNT(*), 0 FROM public.packages
UNION ALL SELECT 'public.package_services', COUNT(*), 0 FROM public.package_services
UNION ALL SELECT 'public.package_service_limits', COUNT(*), 0 FROM public.package_service_limits
UNION ALL SELECT 'public.checkout_pricing_policies', COUNT(*), 3 FROM public.checkout_pricing_policies
UNION ALL SELECT 'public.order_status_transitions', COUNT(*), 44 FROM public.order_status_transitions
UNION ALL SELECT 'public.app_version_configs', COUNT(*), 2 FROM public.app_version_configs
UNION ALL SELECT 'public.system_configurations (non-secret)', COUNT(*), 5 FROM public.system_configurations WHERE is_secret = false
ORDER BY table_name;

-- 1B. Verify numeric totals, null/duplicate checks, and soft-delete counts
SELECT
  (SELECT ROUND(COALESCE(SUM(price), 0)::numeric, 2) FROM public.service_prices) AS service_prices_total_sum,
  (SELECT COUNT(*) FROM public.service_prices WHERE price IS NULL OR price < 0) AS invalid_price_rows,
  (SELECT COUNT(*) FROM public.service_categories WHERE deleted_at IS NOT NULL) AS soft_deleted_categories,
  (SELECT COUNT(*) FROM public.services WHERE deleted_at IS NOT NULL) AS soft_deleted_services;

-- 2. Verify excluded operational tables remain empty (0 rows)
SELECT 'public.customers' AS excluded_table, COUNT(*) AS target_count FROM public.customers
UNION ALL SELECT 'public.customer_addresses', COUNT(*) FROM public.customer_addresses
UNION ALL SELECT 'public.orders', COUNT(*) FROM public.orders
UNION ALL SELECT 'public.order_items', COUNT(*) FROM public.order_items
UNION ALL SELECT 'public.notifications', COUNT(*) FROM public.notifications
UNION ALL SELECT 'public.notification_delivery_attempts', COUNT(*) FROM public.notification_delivery_attempts
UNION ALL SELECT 'public.device_tokens', COUNT(*) FROM public.device_tokens
ORDER BY excluded_table;

-- 3. Verify 100% Auth-to-profile UUID match (0 orphans)
SELECT
  (SELECT COUNT(*) FROM public.profiles p JOIN auth.users u ON u.id = p.id) AS matched_profiles,
  (SELECT COUNT(*) FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id WHERE p.id IS NULL) AS auth_without_profile,
  (SELECT COUNT(*) FROM public.profiles p LEFT JOIN auth.users u ON u.id = p.id WHERE u.id IS NULL) AS orphan_profiles;

-- 4. Verify notification-worker schema & 42702 fix + service_role-only grants
SELECT
  p.proname AS function_name,
  (
    SELECT EXISTS (
      SELECT 1
      FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
      WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
    )
  ) AS public_exec,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_exec,
  (pg_get_functiondef(p.oid) LIKE '%ON CONFLICT ON CONSTRAINT worker_leases_pkey%') AS has_42702_fix
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('acquire_or_renew_worker_lease', 'verify_worker_lease', 'release_worker_lease')
ORDER BY p.proname;

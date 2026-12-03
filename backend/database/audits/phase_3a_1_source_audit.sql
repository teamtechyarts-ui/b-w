-- ============================================================================
-- BRIGHT & WHITE — PHASE 3A.1: SOURCE SUPABASE READ-ONLY CATALOG AUDIT
-- Project Reference: snvfpzjovkjjdslgmwjy
--
-- STRICTLY READ-ONLY (SELECT ONLY).
-- Contains NO DDL, NO DML, NO PII, and NO password/secret exports.
-- In Supabase Dashboard SQL Editor, run each numbered SECTION individually
-- (or run the full script via read-only psql) and save the JSON/CSV outputs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION 01: Public tables and views
-- ----------------------------------------------------------------------------
SELECT
  table_schema,
  table_name,
  table_type
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_type, table_name;

-- ----------------------------------------------------------------------------
-- SECTION 02: Public columns, data types, defaults, and nullability
-- ----------------------------------------------------------------------------
SELECT
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
FROM information_schema.columns c
JOIN information_schema.tables t
  ON t.table_schema = c.table_schema
 AND t.table_name = c.table_name
WHERE c.table_schema = 'public'
  AND t.table_type = 'BASE TABLE'
ORDER BY c.table_name, c.ordinal_position;

-- ----------------------------------------------------------------------------
-- SECTION 03: Primary keys, foreign keys, unique constraints, check constraints
-- ----------------------------------------------------------------------------
SELECT
  c.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type, -- p=PK, f=FK, u=UNIQUE, c=CHECK
  pg_get_constraintdef(con.oid) AS constraint_definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
ORDER BY c.relname, con.contype, con.conname;

-- ----------------------------------------------------------------------------
-- SECTION 04: Installed extensions and versions
-- ----------------------------------------------------------------------------
SELECT
  e.extname AS extension_name,
  e.extversion AS installed_version,
  n.nspname AS extension_schema
FROM pg_extension e
JOIN pg_namespace n ON n.oid = e.extnamespace
ORDER BY e.extname;

-- ----------------------------------------------------------------------------
-- SECTION 05: Custom enum types and their values
-- ----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  t.typname AS enum_name,
  e.enumsortorder AS sort_order,
  e.enumlabel AS enum_value
FROM pg_type t
JOIN pg_enum e ON e.enumtypid = t.oid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public'
ORDER BY t.typname, e.enumsortorder;

-- ----------------------------------------------------------------------------
-- SECTION 06: Public index definitions
-- ----------------------------------------------------------------------------
SELECT
  tablename AS table_name,
  indexname AS index_name,
  indexdef AS index_definition
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- ----------------------------------------------------------------------------
-- SECTION 07: RLS enabled and RLS forced status on public tables
-- ----------------------------------------------------------------------------
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  pg_get_userbyid(c.relowner) AS owner
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname;

-- ----------------------------------------------------------------------------
-- SECTION 08: All RLS policies on public tables
-- ----------------------------------------------------------------------------
SELECT
  tablename AS table_name,
  policyname AS policy_name,
  permissive,
  roles,
  cmd AS command,
  qual AS using_expression,
  with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- ----------------------------------------------------------------------------
-- SECTION 09: Triggers and trigger definitions (public + auth.users)
-- ----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  t.tgname AS trigger_name,
  t.tgenabled AS enabled_mode,
  pg_get_triggerdef(t.oid) AS trigger_definition
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal
  AND n.nspname IN ('public', 'auth')
ORDER BY n.nspname, c.relname, t.tgname;

-- ----------------------------------------------------------------------------
-- SECTION 10: Required public function signatures, definitions, security, owners
-- ----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS arguments,
  pg_get_function_result(p.oid) AS return_type,
  pg_get_userbyid(p.proowner) AS owner,
  p.prosecdef AS is_security_definer,
  p.proconfig AS config_settings,
  pg_get_functiondef(p.oid) AS function_definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'handle_new_user',
    'has_role',
    'is_admin',
    'is_manager',
    'is_admin_or_manager',
    'has_facility_access',
    'current_driver_id',
    'acquire_or_renew_worker_lease',
    'verify_worker_lease',
    'release_worker_lease'
  )
ORDER BY p.proname, arguments;

-- ----------------------------------------------------------------------------
-- SECTION 11A: Table grants on public schema
-- ----------------------------------------------------------------------------
SELECT
  table_name,
  grantee,
  string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')
GROUP BY table_name, grantee
ORDER BY table_name, grantee;

-- ----------------------------------------------------------------------------
-- SECTION 11B: Sequence grants on public and auth schemas
-- ----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  c.relname AS sequence_name,
  r.rolname AS grantee,
  has_sequence_privilege(r.rolname, c.oid, 'USAGE') AS can_usage,
  has_sequence_privilege(r.rolname, c.oid, 'SELECT') AS can_select,
  has_sequence_privilege(r.rolname, c.oid, 'UPDATE') AS can_update
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN (
  SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
) r
WHERE c.relkind = 'S'
  AND n.nspname IN ('public', 'auth')
ORDER BY n.nspname, c.relname, r.rolname;

-- ----------------------------------------------------------------------------
-- SECTION 11C: Function execute grants for required functions
-- ----------------------------------------------------------------------------
SELECT
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS arguments,
  (
    SELECT EXISTS (
      SELECT 1
      FROM aclexplode(
        COALESCE(p.proacl, acldefault('f', p.proowner))
      ) AS a
      WHERE a.grantee = 0
        AND a.privilege_type = 'EXECUTE'
    )
  ) AS public_exec,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_exec
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'handle_new_user',
    'has_role',
    'is_admin',
    'is_manager',
    'is_admin_or_manager',
    'has_facility_access',
    'current_driver_id',
    'acquire_or_renew_worker_lease',
    'verify_worker_lease',
    'release_worker_lease'
  )
ORDER BY p.proname, arguments;

-- ----------------------------------------------------------------------------
-- SECTION 12A: Auth schema column definitions (auth.users & auth.identities)
-- ----------------------------------------------------------------------------
SELECT
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'auth'
  AND table_name IN ('users', 'identities')
ORDER BY table_name, ordinal_position;

-- ----------------------------------------------------------------------------
-- SECTION 12B: Auth constraints, foreign keys, sequences & latest migration version
-- ----------------------------------------------------------------------------
SELECT
  c.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  pg_get_constraintdef(con.oid) AS constraint_definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'auth'
  AND c.relname IN ('users', 'identities')
ORDER BY c.relname, con.contype, con.conname;

SELECT
  MAX(version) AS latest_auth_migration_version,
  COUNT(*) AS total_auth_migrations
FROM auth.schema_migrations;

-- ----------------------------------------------------------------------------
-- SECTION 13: Auth & profile aggregate counts (NO PII, NO user IDs)
-- ----------------------------------------------------------------------------
SELECT
  (SELECT COUNT(*) FROM auth.users) AS auth_users_count,
  (SELECT COUNT(*) FROM auth.identities) AS auth_identities_count,
  (SELECT COUNT(*) FROM public.profiles) AS profiles_count,
  (
    SELECT COUNT(*)
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
  ) AS profiles_matching_auth_uuids,
  (
    SELECT COUNT(*)
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE u.id IS NULL
  ) AS profiles_without_auth_account,
  (
    SELECT COUNT(*)
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    WHERE p.id IS NULL
  ) AS auth_accounts_without_profile;

-- ----------------------------------------------------------------------------
-- SECTION 14: Aggregate role distribution (NO PII, NO user IDs)
-- ----------------------------------------------------------------------------
SELECT
  COALESCE(r.code::text, '(no_role_assigned)') AS role_code,
  COUNT(DISTINCT p.id) AS profile_count,
  COUNT(DISTINCT CASE WHEN p.is_active THEN p.id END) AS active_profile_count
FROM public.profiles p
LEFT JOIN public.profile_roles pr ON pr.profile_id = p.id
LEFT JOIN public.roles r ON r.id = pr.role_id
GROUP BY COALESCE(r.code::text, '(no_role_assigned)')
ORDER BY role_code;

-- ----------------------------------------------------------------------------
-- SECTION 15: Exact row counts for approved migration tables
-- ----------------------------------------------------------------------------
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
UNION ALL SELECT 'service_prices (facility_id IS NOT NULL)', COUNT(*) FROM public.service_prices WHERE facility_id IS NOT NULL
UNION ALL SELECT 'packages', COUNT(*) FROM public.packages
UNION ALL SELECT 'package_services', COUNT(*) FROM public.package_services
UNION ALL SELECT 'package_service_limits', COUNT(*) FROM public.package_service_limits
ORDER BY table_name;

-- ----------------------------------------------------------------------------
-- SECTION 16: Notification-worker schema & 42702 fix verification
-- ----------------------------------------------------------------------------
SELECT
  c.table_name,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.table_name IN (
    'notifications',
    'notification_delivery_attempts',
    'device_tokens',
    'notification_preferences',
    'worker_leases'
  )
ORDER BY c.table_name, c.ordinal_position;

SELECT
  p.proname AS function_name,
  (pg_get_functiondef(p.oid) LIKE '%ON CONFLICT ON CONSTRAINT worker_leases_pkey%') AS has_42702_constraint_fix,
  (pg_get_functiondef(p.oid) LIKE '%#variable_conflict use_column%') AS has_variable_conflict_guard
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'acquire_or_renew_worker_lease';

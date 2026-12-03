-- ============================================================================
-- BRIGHT & WHITE — 02_TARGET_PREFLIGHT.SQL (STRICTLY READ-ONLY)
-- Target Project: ifnunfozygojtuiscrmd
--
-- IMPORTANT: Confirm you are connected to Supabase project ifnunfozygojtuiscrmd
-- in the Dashboard URL before running. Run each numbered SECTION individually
-- in Supabase SQL Editor (or all at once via read-only psql).
-- Safe on both empty and non-empty projects. Consistent with phase_3a_1_target_audit.sql.
-- ============================================================================

-- SECTION 01: Public tables, views, and estimated live row counts
SELECT
  t.table_schema,
  t.table_name,
  t.table_type,
  COALESCE(s.n_live_tup, 0) AS estimated_live_rows
FROM information_schema.tables t
LEFT JOIN pg_stat_user_tables s
  ON s.schemaname = t.table_schema
 AND s.relname = t.table_name
WHERE t.table_schema = 'public'
ORDER BY t.table_type, t.table_name;

-- SECTION 02: Public column inventory (for any pre-existing tables)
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

-- SECTION 03: Required extensions availability & installation status
SELECT
  name AS extension_name,
  default_version,
  installed_version
FROM pg_available_extensions
WHERE name IN ('postgis', 'pgcrypto', 'uuid-ossp', 'pg_trgm')
ORDER BY name;

-- SECTION 04: Existing custom functions and signatures in public schema
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS arguments,
  pg_get_function_result(p.oid) AS return_type,
  pg_get_userbyid(p.proowner) AS owner,
  p.prosecdef AS is_security_definer,
  p.proconfig AS config_settings
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname, arguments;

-- SECTION 05: Existing triggers on public and auth schemas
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

-- SECTION 06: Existing RLS policies on public schema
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

-- SECTION 07: Target Auth state & schema migration version (compare against source)
SELECT
  (SELECT COUNT(*) FROM auth.users) AS existing_auth_users,
  (SELECT COUNT(*) FROM auth.identities) AS existing_auth_identities,
  (SELECT MAX(version) FROM auth.schema_migrations) AS latest_auth_migration;

-- SECTION 08: Target auth.users & auth.identities column compatibility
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

-- SECTION 09: Safe Storage schema/buckets availability check
-- Note: A missing storage schema is NOT a failed preflight; record as NOT AVAILABLE.
SELECT
  EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') AS storage_schema_exists,
  EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) AS storage_buckets_table_exists;

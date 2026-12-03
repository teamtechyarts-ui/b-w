# Bright & White — 06: Auth Migration Plan (`auth.users` & `auth.identities`)

- **Source**: `snvfpzjovkjjdslgmwjy` (54 `auth.users` rows)
- **Target**: `ifnunfozygojtuiscrmd`
- **Goal**: Preserve all 54 Auth account UUIDs, identities, and (where verified compatible) bcrypt password hashes without damaging existing accounts or triggering profile conflicts.

---

## Mandatory Pre-Check (STOP Gate Before Any Auth Migration)

Compare `01_source_preflight.sql` / `phase_3a_1_source_audit.sql` (`SECTION 12A` & `SECTION 12B`) against `02_target_preflight.sql` (`SECTION 12A` & `SECTION 12B`):
1. Confirm `target.existing_auth_users = 0` and `target.existing_auth_identities = 0`.
2. Confirm `auth.users` and `auth.identities` column names, data types, and constraints match between source and target (or note any newly added nullable columns with defaults on target).
3. Confirm `auth.schema_migrations` latest version on target is `>=` source.

**STOP** if target already has conflicting Auth users or incompatible NOT NULL columns without defaults.

---

## Preferred Approach: Direct PostgreSQL Auth Migration (Preserves UUIDs + Password Hashes)

Requires direct PostgreSQL connection (`postgres` role / Supabase Database Password) on both source and target.

### Why Direct PostgreSQL Is Preferred
- Preserves exact `auth.users.id` UUIDs (required for `public.profiles.id` FK and all `profile_roles`, `facility_employees`, `drivers`, and `checkout_pricing_policies.created_by` references).
- Preserves `encrypted_password` (bcrypt hashes) so users do **not** need password resets.
- Preserves `auth.identities` (email/phone/provider bindings), `email_confirmed_at`, `phone_confirmed_at`, and `raw_user_meta_data`.

### Trigger Coordination (`public.handle_new_user`)
- In the Bright & White schema, `on_auth_user_created` (`public.handle_new_user()`) fires `AFTER INSERT ON auth.users` and inserts into `public.profiles` (`ON CONFLICT (id) DO NOTHING`).
- **Safe execution sequence**:
  1. Ensure `public.profiles` schema exists on target, and **disable only the user trigger** during the `auth.users` import transaction (or import `auth.users` + `auth.identities` before attaching the `on_auth_user_created` trigger on target, then attach the trigger immediately after `public.profiles` is imported by `05_reference_data_import.mjs`).
  2. Export from source (local encrypted/restricted file, never committed to Git):
     ```bash
     pg_dump --data-only --column-inserts --table=auth.users --table=auth.identities "<SOURCE_PG_URL>" > .migration-export/auth_data.sql
     ```
  3. Import into target inside a single transaction (`psql -v ON_ERROR_STOP=1 --single-transaction -f .migration-export/auth_data.sql "<TARGET_PG_URL>"`).
  4. Re-enable / attach `on_auth_user_created` trigger on `auth.users` immediately after `05_reference_data_import.mjs` finishes importing all 54 `public.profiles` rows.
  5. Securely delete `.migration-export/auth_data.sql` after verification.

### Verification (Before Claiming Login Preservation)
- Verify `SELECT COUNT(*) FROM auth.users` = `54` and `SELECT COUNT(*) FROM auth.identities` matches source count.
- Verify login with 1 test admin account and 1 test staff/driver account against target Supabase Auth before production cutover.
- *Do not claim login preservation is guaranteed until live sign-in against `ifnunfozygojtuiscrmd` is verified.*

---

## Fallback Approach: Supabase Auth Admin API + Controlled Password Reset

Use **only** if direct PostgreSQL access to `auth.users` is unavailable or `auth.users` schema versions are incompatible:
1. Recreate each of the 54 accounts via GoTrue Admin API (`POST /auth/v1/admin/users`) passing explicit `id` (preserving exact UUID), `email`/`phone`, `email_confirm: true` / `phone_confirm: true`, and `user_metadata` (never using public `/signup`, which generates random UUIDs).
2. Because standard Admin API `createUser` does not import raw bcrypt hashes unless supported by GoTrue's `password_hash` admin field on your Supabase version, notify active staff/users to complete a controlled password reset via `/v1/auth/forgot-password` before cutover.

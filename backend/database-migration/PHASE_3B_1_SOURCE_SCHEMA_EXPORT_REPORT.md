# Bright & White — Phase 3B.1: Source Schema Export Report

- **Source Project**: `snvfpzjovkjjdslgmwjy` (`https://snvfpzjovkjjdslgmwjy.supabase.co`)
- **Target Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Phase 3B.1 Source Export Status**: **`BLOCKED`**
- **`source_public_schema.sql` Generated**: **NO (intentionally not fabricated)**

---

## 1. Environment & Tooling Check

| Check | Status | Details |
|---|---|---|
| PostgreSQL `pg_dump.exe` | **INSTALLED** | `C:\Program Files\PostgreSQL\17\bin\pg_dump.exe` |
| `SOURCE_PG_URL` configured | **MISSING (`False`)** | Not present in `backend/.env` or process environment |
| Source data exporter (`04_reference_data_export.mjs --dry-run`) | **VERIFIED (PASS)** | 18/18 tables, 569 public rows, 5 non-secret `system_configurations`, exit `0` |
| `backend/.gitignore` protection | **VERIFIED (PASS)** | Ignores `database-migration/source_public_schema.sql` and `.migration-export/` |

---

## 2. Required Connection Setting (Do Not Share Password in Chat)

To unblock live schema-only export, configure **`SOURCE_PG_URL`** locally in your PowerShell session (do **not** paste the password in chat and do **not** commit it to Git):

- **Where to obtain it**: Supabase Dashboard → Project `snvfpzjovkjjdslgmwjy` → **Project Settings → Database → Connection string (URI)** (Direct connection or Session Pooler URI with `sslmode=require`).
- **Environment variable name**: `SOURCE_PG_URL`
- **Format**:
  ```powershell
  $env:SOURCE_PG_URL = "postgresql://postgres:<DB_PASSWORD>@db.snvfpzjovkjjdslgmwjy.supabase.co:5432/postgres?sslmode=require"
  ```
  *(If IPv4-only networking is used, use the Supabase Session Pooler URI from the same Dashboard page.)*

---

## 3. Exact Reproducible `pg_dump` Command

Once `SOURCE_PG_URL` is set in your local shell, run:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe" `
  --schema-only `
  --no-owner `
  --no-privileges `
  --schema=public `
  --file="backend/database-migration/source_public_schema.sql" `
  "$env:SOURCE_PG_URL"
```

Guarantees:
- `--schema=public`: exports `public` schema only (no `auth.*` or `storage.*` internal DDL).
- `--schema-only`: zero production table data.
- `--no-owner --no-privileges`: portable across Supabase projects; explicit `GRANT`/`REVOKE` statements (such as `service_role`-only lease RPC grants) are applied in the reviewed target schema step.

---

## 4. Pre-Dump Live Source Inventory (Read-Only OpenAPI + Repo Cross-Check)

Until `source_public_schema.sql` is captured via `pg_dump.exe`, the following verified baseline from live read-only OpenAPI (`GET /rest/v1/`) and the 75 migration files establishes what the dump will be audited against (see [PHASE_3B_SOURCE_SCHEMA_PARITY_REPORT.md](file:///D:/techyArts/B-W/backend/database-migration/PHASE_3B_SOURCE_SCHEMA_PARITY_REPORT.md) and [BACKEND_DEPENDENCY_INVENTORY.md](file:///D:/techyArts/B-W/backend/database-migration/BACKEND_DEPENDENCY_INVENTORY.md)):

- **Live Public Relations**: **94** total = **86** app tables + **5** app views (`admin_driver_performance`, `admin_facility_performance`, `admin_machine_utilization`, `admin_order_analytics`, `admin_revenue_analytics`) + **3** PostGIS extension relations (`spatial_ref_sys`, `geography_columns`, `geometry_columns` — must be excluded from manual recreation).
- **Live Public RPCs**: **316** total = **62** app RPCs exposed in OpenAPI + **254** PostGIS/`pgcrypto` extension functions (must be excluded from manual recreation).
- **Triggers / RLS Policies / Indexes / Constraints / Function Grants**: **Pending live `pg_dump`** (repo migrations define ~53 triggers, ~27 policies, ~99 indexes, 15 enum types; exact live catalog counts require `source_public_schema.sql` or `01_source_preflight.sql`).
- **Live-vs-Repo Drift Requiring `pg_dump` Resolution**:
  - **17 / 49** backend-called RPCs exist in `backend/supabase/migrations/` but do not appear in live OpenAPI.
  - **2** backend-referenced tables (`password_reset_challenges`, `push_devices`) + `loyalty_transactions` exist in `backend/supabase/migrations/` but do not appear in live OpenAPI.

---

## 5. Safety Confirmation

- Source database `snvfpzjovkjjdslgmwjy` was **never modified**.
- No schema dump was fabricated or executed.
- No credentials or secrets were printed or stored in reports.

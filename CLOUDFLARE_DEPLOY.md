# Verify Plus — GitHub → Cloudflare Builds & D1 Deployment Guide

This repository is configured as a **fresh, independent Cloudflare Workers + D1 project** (zero links to any previous repository, staging Worker, or account). Push this repository to a **new GitHub repo** and connect it directly to **Cloudflare Workers Builds**.

## 1. Repository Files Prepared for Cloudflare
- **`wrangler.jsonc`**: Worker config (`verify-plus`), `compatibility_flags: ["nodejs_compat"]`, `dist/` static assets with SPA routing, `/api/*` routed through `cloudflare/worker.ts`, and `DB` D1 binding.
- **`.github/workflows/ci.yml`**: Independent GitHub Actions CI checking TypeScript (`npm run lint`) and Vite build (`npm run build`) on `main`.
- **`public/_headers`**: Security and caching headers for static assets, service worker, and APKs.
- **`cloudflare/migrations/0001_initial_schema.sql`**: Complete D1 (SQLite) schema matching all **18 PostgreSQL tables**, indexes, foreign keys, and constraints in `src/db/schema.ts`.
- **`cloudflare/migrations/0002_seed_defaults.sql`**: Idempotent RBAC roles & permissions seed (`INSERT OR IGNORE`).
- **`scripts/export-postgres-to-d1.ts`** (`npm run d1:export`): Read-only PostgreSQL → D1 SQLite exporter covering all 18 tables in foreign-key dependency order (never modifies or deletes PostgreSQL data; output `cloudflare/migrations/data-export.sql` is gitignored).
- **`cloudflare/worker.ts`, `cloudflare/d1Crypto.ts`, `cloudflare/d1Api.ts`, `cloudflare/d1ExtendedRoutes.ts`, `cloudflare/d1AdminRoutes.ts`, `cloudflare/d1MegadataRoutes.ts`**: Native D1 API runtime supporting:
  - `GET /api/health` (live D1 connectivity & schema check)
  - `GET /api/theme` & `GET /api/services` (real provider readiness & pricing from D1)
  - `GET /api/auth/bootstrap-status`, `POST /api/auth/claim-admin` (one-time, locked after first admin), `POST /api/auth/register`, `POST /api/auth/login` (compatible with existing Postgres `scrypt` hashes), `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/change-password`, `POST /api/auth/pin`
  - `GET /api/customer/dashboard`, `GET /api/customer/verifications`, `GET /api/customer/verifications/:reference` (decrypts authorized data with `ENCRYPTION_KEY`)
  - `GET /api/customer/notifications`, `POST /api/customer/notifications/:id/read`, `POST /api/customer/notifications/mark-read`
  - `GET /api/customer/api-keys`, `POST /api/customer/api-keys`, `DELETE /api/customer/api-keys/:id`
  - `GET /api/customer/wallet`, `POST /api/customer/wallet/initialize-funding`, `POST /api/customer/wallet/verify-paystack`, `POST /api/customer/wallet/reconcile-pending`
  - `POST /api/webhooks/payments` (HMAC-SHA512 raw-body Paystack webhook with atomic double-credit protection)
  - `GET /api/customer/vtu/history`, `GET /api/customer/nin-modification/catalog`
  - Admin Console: `GET /api/admin/overview`, `GET /api/admin/customers`, `PATCH /api/admin/customers/:id/status`, `GET /api/admin/customers/:id/transactions`, `POST /api/admin/customers/:id/wallet-adjust`, `GET /api/admin/verifications`, `GET /api/admin/services`, `PATCH /api/admin/services/:id`, `GET/PUT /api/admin/api-config`, `GET /api/admin/finance`, `GET /api/admin/logs`, admin notifications, `GET/PUT /api/admin/theme`, `GET /api/admin/megadata4u/status`, `POST /api/admin/megadata4u/test-connection`

---

## 2. Step-by-Step GitHub → Cloudflare Setup

### Step A: Create a New D1 Database
In **Cloudflare Dashboard → Storage & Databases → D1 SQL Database** (or via CLI):
```bash
npx wrangler d1 create verify-plus-db
```
Copy the generated `database_id` into `wrangler.jsonc`, replacing:
```jsonc
"database_id": "REPLACE_WITH_YOUR_D1_DATABASE_ID"
```

### Step B: Connect Your New GitHub Repo in Cloudflare Workers Builds
In **Cloudflare Dashboard → Workers & Pages → Create → Workers → Connect to Git**:
1. Select your **new** GitHub repository and branch (`main`).
2. Configure build & deploy settings:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory:** `/` (default)
3. Add **Variables and Secrets** in **Worker Settings → Variables and Secrets** (never commit secrets to GitHub):
   - `APP_URL` (Text) — e.g. `https://your-domain.com`
   - `ENCRYPTION_KEY` (Secret) — **64-character hex string** (reuse your existing key so encrypted DB secrets/results decrypt cleanly on D1)
   - `PAYSTACK_SECRET_KEY` (Secret) — live key starting with `sk_live_...`
   - `PAYSTACK_WEBHOOK_SECRET` (Secret, optional) — omit to verify with `PAYSTACK_SECRET_KEY`
   - `ADMIN_SETUP_PASSWORD` (Secret, optional) — only needed on a brand-new empty D1 database to claim the first Super Admin via `/api/auth/claim-admin`
   - `BACKEND_ORIGIN` (Text, optional) — only needed temporarily if you want to proxy unported Express routes (listed below)

### Step C: Apply D1 Schema & Default Seed (Safe & Repeatable)
```bash
npx wrangler d1 migrations apply verify-plus-db --remote
```

### Step D: Safely Migrate Existing PostgreSQL Data to D1
On a trusted machine with your existing PostgreSQL environment variables (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`) set:
```bash
npm run d1:export
npx wrangler d1 execute verify-plus-db --remote --file=cloudflare/migrations/data-export.sql
```
- `npm run d1:export` is **read-only** on PostgreSQL—it does not delete, reset, or alter live records.
- `INSERT OR IGNORE` makes the import repeatable without overwriting existing rows.
- `cloudflare/migrations/data-export.sql` is ignored by `.gitignore` so user records are never committed to GitHub.

### Step E: Custom Domain & Paystack Webhook
1. Attach your custom domain under **Worker Settings → Domains & Routes**.
2. Set your **Paystack Dashboard Webhook URL** to:
   ```text
   https://<your-domain>/api/webhooks/payments
   ```
3. Visit `https://<your-domain>/api/health` and confirm HTTP `200` with `"systemOfRecord": "cloudflare-d1"` and `"database": "ready"`.

---

## 3. Manual Requirements & Unported Routes (Be Aware)
**Credentials/values you must supply manually:**
- New D1 `database_id` in `wrangler.jsonc`
- Worker secrets: `ENCRYPTION_KEY`, `PAYSTACK_SECRET_KEY`, optional `PAYSTACK_WEBHOOK_SECRET`, optional `ADMIN_SETUP_PASSWORD`, optional `MEGADATA4U_API_TOKEN`
- Custom domain & `APP_URL`
- Connecting your new GitHub repository in Cloudflare Dashboard

**Specialized Express routes still needing migration (not mocked):**
- Email verification / forgot-password / reset-password emails (`nodemailer`)
- Zainverify NIN/BVN verification submissions, service-specific status reconciliation, and validated Base64 PDF slips
- NIN modification submissions, document uploads, and admin review endpoints
- Megadata4u VTU live catalog, meter/IUC validation, and purchase execution
- Admin team management, Zainverify configuration health checks (without billable probes), CSV export, and reseller API (`/api/v1/*`)

Until those remaining modules are ported into Cloudflare Workers, either leave `BACKEND_ORIGIN` pointing to your live Express backend so `cloudflare/worker.ts` seamlessly proxies only those routes, or leave `BACKEND_ORIGIN` empty (unported routes return HTTP `501` JSON without mock responses).

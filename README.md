# Verify Plus — NIN & BVN Verification Platform

Nigerian identity verification platform built with **React, TypeScript, Tailwind CSS, Vite PWA**, and a **Cloudflare Worker + D1** production backend (with Capacitor Android support). The repository retains the earlier Express/Drizzle/PostgreSQL implementation for legacy development/reference; the Cloudflare-native Worker is the production target for this readiness branch.

## Architecture

- **Frontend (`src/pages/`, `src/components/`)**: Landing page, Customer Portal, Protected RBAC Admin Console, Printable/Exportable Receipts, and installable PWA.
- **Frontend (`src/pages/`, `src/components/`)**: Landing page, Customer Portal, RBAC Admin Console, receipts, PWA and Android-compatible UI.
- **Production backend (`cloudflare/worker.ts`, `cloudflare/d1*.ts`)**: Cloudflare Worker routes for sessions, customer/admin workflows, payments, identity verification, VTU, developer API and health checks.
- **Production database (`cloudflare/migrations/`)**: Cloudflare D1 SQLite schema and versioned migrations. Do not run PostgreSQL migrations against D1.
- **Identity provider integration (`cloudflare/d1VerificationRoutes.ts`)**: Exact provider operation mappings and encrypted credentials; no guessed endpoint paths. Provider status reconciliation is handled separately and does not resubmit a verification.

## Local & Production Commands

```bash
npm install
npm run build
npm run lint
npm start
```

## Security & NDPC Highlights

- `scrypt` password hashing with per-user salts and `timingSafeEqual` verification.
- AES-256-GCM encryption for stored provider API keys and minimal verification results (30-day retention expiry).
- Raw 11-digit NIN/BVN numbers are masked (`*******4821`), HMAC-hashed for duplicate detection, and scrubbed from all API and audit logs.
- PostgreSQL `FOR UPDATE` row locks and unique `idempotency_key` constraints prevent duplicate wallet debits and double webhook credits.
- First-run **Initial Super Admin Setup** route locks permanently once the first admin account is created (or set `ADMIN_SETUP_PASSWORD` in Secrets).

## Additional Documentation

- See `API_INTEGRATION_GUIDE.md` for wiring your live identity API documentation and payment gateway webhooks.
- See `docs/CLOUDFLARE_NATIVE_READINESS.md` for the Cloudflare Worker/D1 release checklist, security gates and production deployment requirements.
- See `ANDROID_BUILD_GUIDE.md` for packaging the shared Android application via Capacitor.

# Cloudflare-native production readiness audit

Audit date: 2026-12-29  
Repository: `kamweflex/Verifyplus-`  
Working branch: `cloudflare-native-readiness`  
Scope: static source/configuration audit only. No deployment, D1 query, migration, schema execution, data import, or production traffic change was performed.

## Summary

The repository has a Cloudflare Worker entry point and D1 route handlers, but the native Worker is not yet feature-parity with the existing Express API. With `BACKEND_ORIGIN` empty, any API request not matched by a native handler returns HTTP 501. This is an intentional fail-closed behavior; it does not make those routes production-ready.

The configured D1 binding points to the user-created database `verify-plus-db` (ID `d9434604-b7ae-40d2-9f77-3464fd250f95`). This audit did not connect to or modify that database. The two migration files remain unapplied unless the owner applies them separately.

## Confirmed native API coverage

The following routes are explicitly present in the native handler source:

- Health/theme/services: `GET /api/health`, `GET /api/theme`, `GET /api/services`.
- Authentication: `GET /api/auth/bootstrap-status`, `GET /api/auth/me`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/claim-admin`, `POST /api/auth/register`, `PATCH /api/auth/profile`, `POST /api/auth/change-password`, `POST /api/auth/pin`.
- Wallet/Paystack: `GET /api/customer/wallet`, `POST /api/customer/wallet/initialize-funding`, `POST /api/customer/wallet/verify-paystack`, `POST /api/customer/wallet/reconcile-pending`, `POST /api/webhooks/payments`.
- Customer: `GET /api/customer/dashboard`, `GET /api/customer/verifications`, `GET /api/customer/notifications`, `POST /api/customer/notifications/mark-read`, `POST /api/customer/notifications/:id/read`, and API-key list/create/delete routes.
- Admin: overview, customer list/status/transactions/wallet adjustment, verification list, services list/update, API config get/update, finance summary, logs, notifications/read actions, and theme get/update.
- Additional: verification detail, Megadata4u status/test-connection, VTU history, NIN modification catalog.

These are source-level route declarations only; their runtime correctness, migration compatibility, and integration behavior have not been proven by deployment or live testing.

## Express routes with no matching native route found in this audit

These existing Express capabilities require implementation or an explicit documented decision before the app can be called fully native:

- Account recovery and verification: `POST /api/auth/request-verification-code`, `GET /api/auth/verify-email`, `POST /api/auth/verify-code`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`.
- Verification lifecycle: `POST /api/customer/verifications`, `GET /api/customer/verifications/:reference/slip`, `POST /api/customer/verifications/:reference/reconcile`, `POST /api/customer/wallet/sandbox-confirm`.
- Admin operations: verification resolve; NIN modification deletion; Hubbu balance; API-config health check and route probes; refunds and CSV export; admin list/candidates/create/update/delete; notification work-order-reviewed/send.
- Megadata4u administration: catalog, low-balance alert read/update/test, pricing read/update, and history.
- Optimizer: report and optimize.
- VTU: catalog, IUC validation, meter validation, and purchase.
- NIN modification: customer history/record/file/result-file/submit and admin pricing/counts/list/detail/file/result-file/update/delete.
- Developer API mounted under `/api/v1`: services, wallet balance, verify, verification detail and slip. Native parity was not found in the inspected native handler declarations.
- Customer API-key endpoints beyond the routes explicitly found in the native handler need a complete path/method parity check before sign-off.

Because the Worker returns 501 for unmatched routes when `BACKEND_ORIGIN` is empty, these are concrete blockers for a full Cloudflare-native release.

## Configuration and release blockers

1. `APP_URL` is now set to `https://verifyplus.com.ng` in this branch's `wrangler.jsonc`. Confirm the final custom-domain routing and allowed-origin behavior during non-production validation before release.
2. `BACKEND_ORIGIN` is empty. That is consistent with the fully-native target, but means every unported route will return 501. Do not point it at the retired backend as a workaround.
3. `cloudflare/migrations/0001_initial_schema.sql` and `0002_seed_defaults.sql` exist, but were not applied. Validate their table/column coverage and seed behavior before asking for authorization to apply them.
4. CI now also runs a Wrangler Worker bundle dry-run on pushes to `cloudflare-native-readiness`; this bundles/validates without deploying. A run result has not yet been confirmed. Even a passing run does not prove route parity, D1 schema compatibility, authentication/CORS behavior, or provider/payment integration.
5. The native Worker source should receive a focused review of CORS/preflight, error handling, webhook signature validation, rate limiting, and consistency between UI calls and implemented routes before release.

## Safe next steps

1. Finish a route/method parity matrix including frontend API calls and customer API-key subrouter routes.
2. Port missing routes incrementally on this branch, preserving existing UI contracts and applying idempotency, authorization, and safe failure/refund rules to money-moving operations.
3. Add automated route/config tests and run local build/type checks.
4. Review migration SQL against every native query without executing it against D1.
5. Only after review, ask for separate authorization before applying migrations or deploying. Keep `main`, production traffic, secrets, and D1 data unchanged until then.


## Follow-up audit update (2026-12-29)

- Updated `.github/workflows/ci.yml` on `cloudflare-native-readiness` so pushes to the working branch run CI and include `bunx wrangler deploy --dry-run --outdir .wrangler-dry-run --config wrangler.jsonc` after type-check and frontend build. This is a bundle dry-run, not a deployment.
- Kept pull-request CI targeted to `main`; no PR was opened and no merge was performed.
- `APP_URL` is configured as `https://verifyplus.com.ng` in the branch. No secret values were added.
- Route parity remains incomplete; the missing routes listed above are not implemented by this update. D1 migrations remain unapplied and database data remains untouched.

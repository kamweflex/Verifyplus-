# Verify Plus — API Integration Guide

All identity verification calls route through **one centralized backend module**:

```
src/server/verificationAdapter.ts
```

API keys and base URLs are **never** included in frontend JavaScript, browser storage, or the Android APK.

## 1. Environment Variables (Backend Only)

Configure these in your server environment / Secrets panel (never prefix with `VITE_`):

```env
API_PROVIDER_NAME="Your Provider Name"
API_BASE_URL="https://api.your-provider.example"
API_SECRET_KEY="YOUR_SECRET_API_KEY"
API_ENVIRONMENT="mock"   # Change to "sandbox" or "live" after wiring docs
API_TIMEOUT_MS="15000"
```

Administrators can also store encrypted credentials directly under **Admin Console → API Management** (encrypted with AES-256-GCM; full key is never returned again after saving).

## 2. Current Testing Behavior

Until your provider's official endpoint documentation is wired into `runConfiguredProviderAdapter()` inside `src/server/verificationAdapter.ts`:

- `API_ENVIRONMENT=mock` executes the isolated mock testing adapter and clearly labels every response and receipt as **Mock Testing Mode (Not Live)**.
- Numbers ending in `9999` deterministically simulate a failed lookup and automatic wallet refund.
- Numbers ending in `8888` deterministically simulate a network timeout and `needs_reconciliation` status check flow.
- Setting `sandbox` or `live` without adding the provider's exact endpoint mapping safely refuses to invent fake live success responses.

## 3. Wiring Your Real Provider Documentation (e.g. Hubbu)

You can configure your single provider API key directly inside **Admin Console → API Management** without editing code:

1. Enter your provider's HTTPS **API Base URL** (from your logged-in provider developer dashboard).
2. Paste your **API Secret Key** (stored write-only with AES-256-GCM encryption; never exposed to browsers or the APK).
3. Select the **Authentication Header Format** required by your provider:
   - `Authorization: Bearer <key>`
   - `X-API-KEY: <key>`
   - `api-key: <key>`
   - Custom header name
4. Under **Per-Operation Endpoint Mapping**, enter the exact HTTP method and relative path for each operation from your provider docs:
   - `nin.verify`, `nin.info_match`
   - `bvn.verify`, `bvn.info_match`
   - `cac.verify`
   - `nin.modification`, `bvn.modification`
5. Save and click **Run Health Check**, then switch environment from `mock` to `sandbox` or `live` once tested. Unmapped operations safely refuse to run in live/sandbox mode instead of guessing paths.

For the Cloudflare Worker production runtime, review response extraction in `cloudflare/d1VerificationRoutes.ts` and status reconciliation in `cloudflare/d1MegadataRoutes.ts`. Do not rely on the legacy `src/server/verificationAdapter.ts` for Worker behavior. Keep the D1 Worker redaction and encryption paths active so identity numbers and provider secrets are never written to logs.

## 3b. Your Platform's Own Developer REST API (`/api/v1`)

Authenticated customers can create and revoke `nt_live_...` API keys under **Customer Portal → Developer API**. Keys are stored as SHA-256 hashes only and support:

- `GET /api/v1/services` — list enabled services and NGN pricing
- `GET /api/v1/wallet/balance` — check authenticated wallet balance
- `POST /api/v1/verify` — execute an idempotent verification check (`serviceCode`, `fields`, `consentAccepted`, `idempotencyKey`)
- `GET /api/v1/verifications/:reference` — fetch receipt status and masked results

## 4. Paystack Payment Setup (Wallet Funding)

Paystack is the sole payment gateway for this platform. Enter your Paystack Secret Key (`sk_test_...` or `sk_live_...`) directly under **Admin Console → API Management → Paystack Wallet Payments**, or set `PAYSTACK_SECRET_KEY` in server environment variables.

Point your Paystack Dashboard webhook URL to:

```
https://<your-domain>/api/webhooks/payments
```

- Paystack signatures (`x-paystack-signature`) are verified with HMAC-SHA512 over the raw JSON body using your Paystack Secret Key (or optional `PAYSTACK_WEBHOOK_SECRET` override).
- Both webhook settlement and direct **Verify Payment** checks validate `currency === 'NGN'` and the exact kobo amount before crediting wallets through conditional D1 batches, unique idempotency keys, and ledger checks in the Cloudflare Worker.


## 6. Cloudflare Worker + D1 production runtime

The production target on the `cloudflare-native-readiness` branch is the Cloudflare Worker and D1 implementation under `cloudflare/`. The earlier Express/Drizzle/PostgreSQL adapter is legacy/reference code and is not the source of truth for Cloudflare runtime behavior.

- Configure the identity provider's public HTTPS origin, write-only API key, auth mode, and exact per-operation endpoint method/path in Admin Console → API Management. Only approved documented paths should be entered; the Worker deliberately does not guess endpoints.
- Configure the response extraction and status-operation mapping using the provider's actual documentation. Unknown or ambiguous provider responses remain pending and are not charged; only explicit final success settles the D1 wallet.
- The native D1 migration ledger already includes `0001` and `0002`; migrations `0003` and `0004` are pending review/application. Never rerun completed migrations manually.
- Paystack webhook and direct verification use D1 atomic batches and idempotency checks; no PostgreSQL row-lock SQL is used by the Worker.
- The Admin Console → Release Check screen is read-only. It does not apply migrations, change secrets, merge code, or deploy.
- BVN services remain disabled unless the platform has a lawful CBN-authorized access arrangement. In addition to `BVN_ACCESS_AUTHORIZED=true`, the Worker requires `BVN_ACCESS_AUTHORIZATION_REFERENCE` and `BVN_ACCESS_AUTHORIZING_INSTITUTION`. See the CBN's current BVN FAQ: https://www.cbn.gov.ng/PaymentsSystem/BVN.html.
- Pending VTU purchases can be reconciled by a finance administrator only after checking the provider account. Prepaid electricity tokens entered during resolution are encrypted before storage and delivered only to the owning customer.

Do not paste provider keys, Paystack keys, Cloudflare tokens, or administrator setup passwords into chat or commit them to Git. Configure them only in the approved Cloudflare secret/configuration interface.

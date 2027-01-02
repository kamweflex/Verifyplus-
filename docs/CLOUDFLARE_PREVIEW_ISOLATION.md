# Verify Plus Preview isolation

This document describes the isolated Cloudflare Preview target added on `cloudflare-native-readiness`.

## Environments

| Environment | Worker | D1 database | Domain routing |
|---|---|---|---|
| Existing live website | `verifyplus` | Existing live configuration | Existing `verifyplus.com.ng` and `www.verifyplus.com.ng` routes remain untouched |
| Release candidate configuration | `verify-plus` | `verify-plus-db` | No active routes reported by the owner; do not attach production routes during testing |
| Isolated Preview | `verify-plus-preview` | `verify-plus-preview-db` | `workers.dev` only; no custom-domain routes |

## Guardrails

- Preview has its own Wrangler file: `wrangler.preview.jsonc`.
- Preview uses the dedicated Preview D1 ID `19acd173-be3f-4d74-87c6-e31ae3a3c507`; it does not bind the Production D1 ID.
- Preview uses `NODE_ENV=preview`, blank `APP_URL`, blank `BACKEND_ORIGIN`, and provider probes disabled.
- Preview deployment is manual and requires the exact confirmation `DEPLOY_VERIFY_PLUS_PREVIEW`.
- The Preview workflow deploys only `wrangler.preview.jsonc`. It does not run D1 migrations, change routes, or deploy the production Worker.
- CI performs a Wrangler dry-run against both configs. A dry-run validates the bundle/configuration; it does not deploy or contact the live database.
- Production `main`, production D1, existing live Worker routes, and Cloudflare dashboard secrets are not modified by these changes.

## Secrets

GitHub Actions deployment credentials `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are required as repository Actions secrets for the Preview workflow.

Runtime Worker secrets are isolated per Worker. Do not copy production Paystack, VerifyPlatform, Megadata4u, encryption, or administrator secrets into Preview. Configure separate Preview-only credentials and a separate Preview `ENCRYPTION_KEY` if provider-backed or encrypted workflows are to be tested. Never put production customer data in Preview.

## Current limitation

The Preview deployment workflow has been added but has not been dispatched from this environment. No Worker was deployed by this change. After the owner manually runs the Preview workflow, verify the generated `verify-plus-preview.<account-subdomain>.workers.dev` URL and test only with synthetic accounts and sandbox/test provider credentials.

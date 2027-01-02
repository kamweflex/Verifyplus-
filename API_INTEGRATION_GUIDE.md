# VerifyPlus API Integration Guide

The production application runs on the Cloudflare Worker and D1 implementation under `cloudflare/`.

## 1. Identity verification provider — VerifyPlatform

VerifyPlatform is the sole identity-verification provider configured by the production Worker. Manage its base URL, write-only API key, environment and connection status in **Admin Console → API Management → VerifyPlatform API Configuration**.

- Official API origin: `https://verifyplatform.com`
- API keys are stored encrypted in D1 using the Cloudflare Worker `ENCRYPTION_KEY` secret.
- Never place provider credentials in frontend JavaScript, browser storage, Android assets, Git, or customer-visible responses.
- Catalogue refreshes use documented free service-list endpoints. They do not submit paid identity requests.
- A catalogue item is not customer-ready merely because it appears in the provider catalogue. It must be explicitly available on the account, correctly mapped, priced, tested and enabled through the platform's release controls.

The official VerifyPlatform API documentation currently describes request and status endpoints. It does **not** document a provider webhook callback URL, callback payload, signature header or signing algorithm. Therefore VerifyPlus does not publish or claim a VerifyPlatform webhook endpoint at this time. For asynchronous services, the Worker must use the provider's documented status endpoints and reconcile by the saved provider transaction/reference ID. Do not configure the Paystack payment webhook as an identity-provider callback.

### Documented asynchronous status endpoints

| Service | Submit endpoint | Status endpoint |
|---|---|---|
| BVN retrieval | `/api/verification/bvn_retrieval.php` | `/api/verification/bvn_retrieval_status.php` |
| IPE clearance | `/api/verification/ipe.php` | `/api/verification/ipe_status.php` |
| IPE modification clearance | `/api/verification/ipe_modification.php` | `/api/verification/ipe_modification_status.php` |
| NIN validation | `/api/verification/validation.php` | `/api/verification/validation_status.php` |
| NIN personalisation | `/api/verification/personalization.php` | `/api/verification/personalization_status.php` |
| Manual services | Service-specific `*.php` endpoint | `/api/verification/request_status.php` |

Status checks must not resubmit the original request. Preserve provider transaction IDs and use idempotent customer debit/refund settlement. Respect each service's documented refund policy; failed personalisation is not refundable according to the provider documentation.

## 2. Paystack wallet funding

Paystack remains the sole payment gateway for NGN wallet funding. Manage its secret key independently under **Admin Console → API Management → Paystack Wallet Payments**.

Configure this URL in the Paystack Dashboard:

```
https://verifyplus.com.ng/api/webhooks/payments
```

The Worker validates Paystack's `x-paystack-signature` using HMAC-SHA512 over the unmodified request body, checks NGN currency and exact amount, and uses idempotent D1 settlement before crediting a wallet. This webhook is for Paystack payments only.

## 3. VerifyPlus customer REST API

Authenticated customers can create and revoke `nt_live_...` API keys under **Customer Portal → Developer API**.

- `GET /api/v1/services` — list enabled services and NGN prices.
- `GET /api/v1/wallet/balance` — read the authenticated wallet balance.
- `POST /api/v1/verify` — submit an idempotent verification request with explicit consent and an idempotency key.
- `GET /api/v1/verifications/:reference` — read a verification receipt and masked result.

## 4. Production safeguards

- Unknown, pending, timed-out or ambiguous provider responses must not be treated as success.
- Do not debit a customer until the service-specific acceptance/success semantics have been verified.
- Refund only according to the provider's documented service policy and only once.
- Keep BVN access restricted unless the platform has the required documented financial-institution authorization.
- Keep NIN/BVN values masked in logs and encrypt sensitive stored results and files.
- Never use real customer identity data or provider wallet funds for integration tests. Use mocks and automated tests.

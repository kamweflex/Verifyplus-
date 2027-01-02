import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts", import.meta.url), "utf8");
const adminRoutes = readFileSync(new URL("../cloudflare/d1AdminRoutes.ts", import.meta.url), "utf8");
const api = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");
const detail = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");

describe("native D1 verification submission safeguards", () => {
  it("routes only authenticated customer submissions through the native handler", () => {
    assert.ok(api.includes("handleD1VerificationSubmit"));
    assert.ok(route.includes("request.url"));
    assert.ok(route.includes("getAuthenticatedUser(request, db)"));
    assert.ok(route.indexOf("if (!user)") < route.indexOf("request.json()"));
  });

  it("keeps paid identity submissions disabled during the controlled production soft launch", () => {
    const guardAt = route.indexOf("VERIFICATION_SUBMISSIONS_PAUSED");
    const providerAt = route.indexOf("response = await (deps.providerFetch ?? fetch)");
    assert.ok(route.includes("env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true'"));
    assert.ok(route.includes("env.VERIFICATION_SUBMISSIONS_RELEASE_GATE !== 'true'"));
    assert.ok(route.includes("env.NIN_VALIDATION_MANUAL_ENABLED !== 'true'"));
    assert.ok(guardAt >= 0 && providerAt > guardAt);
    assert.ok(route.includes("No provider request was sent and no wallet charge was made."));
  });

  it("requires consent, idempotency, transaction PIN and an enabled service", () => {
    for (const contract of ["body.consentAccepted !== true", "idempotencyInput", "verifyScryptPassword", "is_enabled = 1", "nonRefundableAccepted"]) {
      assert.ok(route.includes(contract), "missing safeguard: " + contract);
    }
  });

  it("validates transaction PINs as exactly four decimal digits", () => {
    assert.ok(route.includes("!/^\\d{4}$/.test(transactionPin)"));
    assert.ok(!route.includes("!/^\\\\d{4}$/.test(transactionPin)"));
  });

  it("handles concurrent duplicate idempotency inserts without an unhandled database error or second provider request", () => {
    const insertAt = route.indexOf("let inserted: { id: number } | null = null;");
    const catchAt = route.indexOf("} catch {", insertAt);
    const duplicateLookupAt = route.indexOf("SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1", catchAt);
    const providerFetchAt = route.indexOf("response = await (deps.providerFetch ?? fetch)", catchAt);
    assert.ok(insertAt >= 0 && catchAt > insertAt);
    assert.ok(duplicateLookupAt > catchAt && providerFetchAt > duplicateLookupAt);
    assert.ok(route.includes("concurrent retry can win the unique idempotency constraint"));
    assert.ok(route.includes("no second provider request or wallet charge was made"));
  });

  it("does not store raw identity fields or put them in provider request logs", () => {
    assert.ok(route.includes("hmacIdentifier"));
    assert.ok(route.includes("maskIdentifier(rawIdentifier)"));
    assert.ok(route.includes("request_redacted"));
    assert.ok(route.includes("responseKeys: Object.keys(responseBody)"));
    assert.ok(!route.includes("JSON.stringify(fields)"));
    assert.ok(route.includes("JSON.stringify({ reference: input.reference, maskedIdentifier: input.maskedIdentifier, operation: input.operation })"));
    const transportHelperStart = route.indexOf("export async function recordProviderTransportFailure");
    const transportHelperEnd = route.indexOf("/** Keep provider diagnostics", transportHelperStart);
    assert.ok(transportHelperStart >= 0 && transportHelperEnd > transportHelperStart);
    const transportHelper = route.slice(transportHelperStart, transportHelperEnd);
    assert.ok(transportHelper.includes("JSON.stringify({ reference: input.reference, maskedIdentifier: input.maskedIdentifier, operation: input.operation })"));
    assert.ok(!transportHelper.includes("JSON.stringify(payload)"));
    assert.ok(!transportHelper.includes("JSON.stringify(fields)"));
  });

  it("fails closed when the provider is not configured for live requests", () => {
    assert.ok(route.includes("String(config.environment) !== 'live'"));
    assert.ok(route.includes("PROVIDER_NOT_READY"));
    assert.ok(route.includes("PROVIDER_ENDPOINT_NOT_CONFIGURED"));
    assert.ok(route.includes('const endpointPath = verifyPlatformRequest.path'));
    assert.ok(!route.includes("const defaults: Record<string, string>"));
    assert.ok(route.includes("redirect: 'error'"));
  });

  it("does not charge unconfirmed outcomes and charges non-refundable async work only after provider acceptance", () => {
    const pending = route.indexOf("if (!response.ok || pending || !explicitSuccess)");
    const success = route.indexOf("const authorizedData = extractAuthorizedData", pending);
    const settlement = route.indexOf("const settlement = await db.batch", success);
    assert.ok(pending >= 0 && success > pending && settlement > success);
    assert.ok(route.includes("const chargeOnProviderAcceptance = response.ok && pending"));
    assert.ok(route.includes("Number(service.is_refundable) === 0"));
    assert.ok(route.includes("status = 'needs_reconciliation'"));
    assert.ok(route.includes("status = 'failed'"));
    assert.ok(route.includes("charged: false"));
  });

  it("encrypts confirmed results and settles wallet ledger atomically with idempotency", () => {
    assert.ok(route.includes("encryptSecretValue"));
    assert.ok(route.includes("INSERT OR IGNORE INTO verification_results"));
    assert.ok(route.includes("UPDATE wallets SET balance_kobo = balance_kobo - ?"));
    assert.ok(route.includes("NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)"));
    assert.ok(route.includes("INSERT INTO wallet_transactions"));
    assert.ok(route.includes("UPDATE verification_requests SET wallet_transaction_id"));
    assert.ok(route.includes("status = 'succeeded'"));
  });

  it("extracts authorized fields from nested provider user_data and masks phone values", () => {
    assert.ok(route.includes("result?.user_data"));
    assert.ok(route.includes("data?.user_data"));
    assert.ok(route.includes("phone_number"));
    assert.ok(route.includes("maskIdentifier(normalized)"));
    assert.ok(route.includes("surname"));
    assert.ok(route.includes("allowed.has('maskedId')"));
  });

  it("does not expose the internal settlement amount in customer detail responses", () => {
    assert.ok(detail.includes("delete authorizedData.__settlementAmountKobo"));
  });
  it("retains bounded, redacted VerifyPlatform diagnostics and distinguishes provider timeouts", () => {
    assert.ok(route.includes("function safeProviderDiagnostic"));
    assert.ok(route.includes("providerMessage: safeProviderDiagnostic(responseBody, rawProviderText)"));
    assert.ok(route.includes("[redacted-number]"));
    assert.ok(route.includes("[redacted-credential]"));
    assert.ok(route.includes("PROVIDER_TIMEOUT"));
    assert.ok(route.includes("error_message = ?, completed_at = ?"));
  });

  it("keeps the transport-failure runtime branch outside wallet settlement and provider retry paths", () => {
    const catchStart = route.indexOf("} catch (error) {", route.indexOf("const startedAt = Date.now();"));
    const finallyStart = route.indexOf("} finally { clearTimeout(timer); }", catchStart);
    assert.ok(catchStart >= 0 && finallyStart > catchStart);
    const transportBranch = route.slice(catchStart, finallyStart);
    assert.ok(transportBranch.includes("classifyProviderTransportFailure(error)"));
    assert.ok(transportBranch.includes("recordProviderTransportFailure(db, json"));
    const helperStart = route.indexOf("export async function recordProviderTransportFailure");
    const helperEnd = route.indexOf("/** Keep provider diagnostics", helperStart);
    const transportHelper = route.slice(helperStart, helperEnd);
    assert.ok(transportHelper.includes("status = 'needs_reconciliation'"));
    assert.ok(transportHelper.includes("PROVIDER_OUTCOME_UNKNOWN"));
    assert.ok(transportHelper.includes("charged: false"));
    assert.ok(!transportBranch.includes("db.batch("), "transport uncertainty must not enter wallet settlement batches");
    assert.ok(!transportBranch.includes("wallet_transactions"), "transport uncertainty must not write a wallet ledger entry");
    assert.ok(!transportBranch.includes("providerFetch"), "transport uncertainty must not automatically retry the provider");
    assert.ok(transportBranch.includes("return recordProviderTransportFailure("), "the branch must stop after recording reconciliation state");
  });

  it("records provider timeouts without retrying or charging and retains plain-text response diagnostics", () => {
    assert.ok(route.includes("Math.min(90000, Number(config.timeout_ms) || 90000)"));
    assert.ok(route.includes("const timeoutMs = Math.max(3000, Math.min(90000, Number(config.timeout_ms) || 90000))"));
    assert.ok(route.includes("rawProviderText = rawText"));
    assert.ok(route.includes("const durationMs = Date.now() - input.startedAt"));
    assert.ok(route.includes("networkDiagnostic"));
    assert.ok(route.includes("PROVIDER_OUTCOME_UNKNOWN"));
    assert.ok(route.includes("http_status, duration_ms, environment, request_redacted, response_redacted, error_code, created_at"));
    assert.ok(route.includes("Check status before retrying; no wallet charge was made."));
  });

  it("does not settle a NIN verification unless a valid provider PDF slip was captured", () => {
    const slipGate = route.indexOf("typeof authorizedData.pdfBase64 !== 'string'");
    const encryptedSettlement = route.indexOf("const encrypted = encryptSecretValue", slipGate);
    assert.ok(slipGate >= 0 && encryptedSettlement > slipGate);
    assert.ok(route.includes("provider_status = 'VERIFIED_SLIP_MISSING'"));
    assert.ok(route.includes("PROVIDER_SLIP_MISSING"));
    assert.ok(route.includes("Your wallet has not been charged"));
    assert.ok(route.includes("charged: false"));
  });

  it("submits VerifyPlatform manual orders as multipart form data and uses live catalogue pricing", () => {
    assert.ok(route.includes("VERIFYPLATFORM_MANUAL_SERVICES"));
    assert.ok(route.includes("Number(selectedManual?.price)"));
    assert.ok(route.includes("conditionalSurchargeNaira"));
    assert.ok(route.includes("new FormData()"));
    assert.ok(route.includes("formData.append(key, value)"));
    assert.ok(route.includes("isVerifyPlatformManual ||"));
    assert.ok(route.includes("Authorization: 'Bearer ' + apiKey"));
    assert.ok(route.includes("Object.fromEntries((selectedManual?.fields || [])"));
    assert.ok(route.includes("(isVerifyPlatformManual && response.status === 429)"));
    assert.ok(route.includes("const manualOrderConflict = isVerifyPlatformManual && response.status === 409"));
  });

  it("bounds provider responses and uses only the adapter's approved endpoint and authentication contract", () => {
    assert.ok(route.includes("Provider response exceeded the 15 MB safety limit."));
    assert.ok(route.includes("rawText.length > 15 * 1024 * 1024"));
    assert.ok(route.includes("endpointPath.length > 200"));
    assert.ok(route.includes("headers: verifyPlatformRequest.headers"));
    assert.ok(route.includes("provider_api_configurations WHERE provider_name = 'VerifyPlatform'"));
    assert.ok(route.includes("endpointPath.includes('\\\\')"));
  });

});

describe("VerifyPlatform provider transport injection", () => {
  it("uses the injectable transport for both status refresh and new submissions", () => {
    const statusRefresh = route.indexOf("providerResponse = await (deps.providerFetch ?? fetch)");
    const submission = route.indexOf("response = await (deps.providerFetch ?? fetch)");
    assert.ok(statusRefresh >= 0, "status refresh must support a deterministic mocked transport");
    assert.ok(submission >= 0, "new submissions must support a deterministic mocked transport");
    assert.ok(route.includes("providerFetch?: typeof fetch"));
  });
});

describe("VerifyPlatform paid-submission release gate ordering", () => {
  it("checks both production gates before loading provider credentials or sending a provider request", () => {
    const gate = route.lastIndexOf("if (env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true' || env.VERIFICATION_SUBMISSIONS_RELEASE_GATE !== 'true')");
    const providerConfig = route.indexOf("SELECT provider_name, base_url, environment, api_key_encrypted", gate);
    const providerFetch = route.indexOf("response = await (deps.providerFetch ?? fetch)", gate);
    assert.ok(gate >= 0, "both paid-submission release gates must be enforced");
    assert.ok(providerConfig > gate, "provider credentials must not be loaded before the release gate");
    assert.ok(providerFetch > providerConfig, "provider transport must remain downstream of the release gate");
    const gateBlock = route.slice(gate, providerConfig);
    assert.ok(gateBlock.includes("VERIFICATION_SUBMISSIONS_PAUSED"));
    assert.ok(gateBlock.includes("No provider request was sent and no wallet charge was made"));
  });
});

describe("VerifyPlatform production release migration gates", () => {
  it("blocks release until the final provider cutover migration is applied", () => {
    assert.ok(adminRoutes.includes("migrationNames.has('0016_complete_verifyplatform_cutover')"));
  });
});

describe("Historical provider migration safety contracts", () => {
  const providerMigration = readFileSync(new URL("../cloudflare/migrations/0011_preserve_provider_configurations.sql", import.meta.url), "utf8");
  const ipeMigration = readFileSync(new URL("../cloudflare/migrations/0010_zainverify_ipe_modification_clearance.sql", import.meta.url), "utf8");
  const cacMigration = readFileSync(new URL("../cloudflare/migrations/0009_zainverify_cac_lookup_fields.sql", import.meta.url), "utf8");

  it("creates separate provider storage and copies the current encrypted provider without moving Paystack", () => {
    assert.ok(providerMigration.includes("CREATE TABLE IF NOT EXISTS provider_api_configurations"));
    assert.ok(providerMigration.includes("api_key_encrypted"));
    assert.ok(providerMigration.includes("INSERT OR IGNORE INTO provider_api_configurations"));
    assert.ok(providerMigration.includes("FROM api_configurations"));
    assert.ok(providerMigration.includes("ORDER BY id DESC LIMIT 1"));
    assert.ok(!providerMigration.includes("paystack_secret_key"));
  });

  it("adds IPE Modification Clearance disabled, unpriced and distinct from NIN Modification", () => {
    assert.ok(ipeMigration.includes("'ipe_modification_clearance'"));
    assert.ok(ipeMigration.includes("'ipe.modification'"));
    assert.ok(ipeMigration.includes(",0,0,0,0,0,1,"));
    assert.ok(ipeMigration.includes("10–20 character Tracking ID"));
  });

  it("updates only the existing CAC service with the provider-required registration type", () => {
    assert.ok(cacMigration.includes("WHERE code = 'cac_verify'"));
    assert.ok(cacMigration.includes("companyType"));
    assert.ok(cacMigration.includes("RC|BN|IT|LP|LLP"));
  });
});

describe("asynchronous provider failure charge disclosure", () => {
  it("distinguishes charged non-refundable failures from provider-confirmed refunds", () => {
    assert.ok(route.includes("const failureWasCharged = Number(row.amount_charged_kobo) > 0"));
    assert.ok(route.includes("const providerRefunded = providerBody.refunded === true || data.refunded === true || result.refunded === true"));
    assert.ok(route.includes("const shouldRefund = failureWasCharged && (providerRefunded || Number(row.is_refundable) === 1)"));
    assert.ok(route.includes("PROVIDER_FAILED_REFUNDED"));
    assert.ok(route.includes("accepted service charge remains applied"));
    assert.ok(route.includes("No VerifyPlus wallet charge was made."));
  });
});

describe("customer verification status refresh rate limit", () => {
  it("limits each authenticated customer's status polling per request", () => {
    assert.ok(route.includes("verification-status:${user.id}:${reference}"));
    assert.ok(route.includes("consumeVerificationLimit(db, `verification-status:${user.id}:${reference}`, 10)"));
    assert.ok(route.includes("Too many status checks. Please wait before checking this request again."));
    assert.ok(route.includes("}, 429)"));
  });
});

describe("VerifyPlatform unresolved identity resubmission guard", () => {
  it("blocks a new idempotency key for an identity with an unresolved provider outcome before provider configuration or transport", () => {
    const unresolvedStart = route.indexOf("const unresolved = await db.prepare(");
    const unresolvedEnd = route.indexOf("if (env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true' || env.VERIFICATION_SUBMISSIONS_RELEASE_GATE !== 'true')", unresolvedStart);
    const providerConfig = route.indexOf("FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform'", unresolvedEnd);
    const providerTransport = route.indexOf("(deps.providerFetch ?? fetch)", providerConfig);
    assert.ok(unresolvedStart >= 0 && unresolvedEnd > unresolvedStart);
    assert.ok(providerConfig > unresolvedEnd);
    assert.ok(providerTransport > providerConfig);
    const guard = route.slice(unresolvedStart, unresolvedEnd);
    assert.ok(guard.includes("WHERE user_id = ? AND service_id = ? AND identifier_hash = ?"));
    assert.ok(guard.includes("status IN ('processing', 'needs_reconciliation')"));
    assert.ok(guard.includes("VERIFICATION_RECONCILIATION_REQUIRED"));
    assert.ok(guard.includes("providerRequestSent: false"));
    assert.ok(guard.includes("walletCharged: false"));
    assert.ok(guard.includes("Do not submit again"));
    assert.ok(!guard.includes("providerFetch"));
    assert.ok(!guard.includes("db.batch("));
  });
});

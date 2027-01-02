import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extractAuthorizedData } from "../cloudflare/d1VerificationRoutes.ts";

const workerSubmit = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts", import.meta.url), "utf8");
const workerDetails = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");
const retirementMigration = readFileSync(new URL("../cloudflare/migrations/0012_retire_legacy_provider_configuration.sql", import.meta.url), "utf8");

describe("VerifyPlatform inline PDF slips", () => {
  it("extracts and validates the documented pdf_base64 response field", () => {
    const pdf = Buffer.from("%PDF-1.4\n%VerifyPlus test fixture\n", "ascii").toString("base64");
    const result = extractAuthorizedData({
      success: true,
      data: { pdf_base64: pdf, user_data: { firstname: "Ada", surname: "Okafor" } },
    }, ["fullName"], "12345678901");
    assert.equal(result.pdfBase64, pdf);
    assert.equal(result.fullName, "Okafor Ada");
  });

  it("accepts provider PDFs larger than 700 KB without downgrading a confirmed NIN lookup to review", () => {
    const bytes = Buffer.alloc(1_100_000, 0x20);
    bytes.write("%PDF-1.4\\n", 0, "ascii");
    const pdf = bytes.toString("base64");
    const result = extractAuthorizedData({
      status: "success",
      response_code: "00",
      user_data: { first_name: "Ada", last_name: "Okafor" },
      pdf_base64: pdf,
    }, ["fullName"], "12345678901");
    assert.equal(result.pdfBase64, pdf);
    assert.equal(result.fullName, "Okafor Ada");
    assert.ok(workerSubmit.includes("rawText.length > 15 * 1024 * 1024"));
    assert.ok(workerSubmit.includes("clean.length <= 14_000_000"));
    assert.ok(workerSubmit.includes("const responseCode = String(responseBody.response_code ?? dataNode.response_code ?? resultNode.response_code ?? '')"));
  });

  it("rejects non-PDF Base64 and never fabricates an official document", () => {
    const notPdf = Buffer.from("not a PDF document", "ascii").toString("base64");
    const result = extractAuthorizedData({ data: { pdf_base64: notPdf } }, [], "12345678901");
    assert.equal(result.pdfBase64, undefined);
    assert.ok(workerDetails.includes("VerifyPlatform did not return a valid Base64 PDF"));
    assert.ok(workerDetails.includes("verify-plus-generated-summary"));
  });

  it("keeps the exact provider PDF in the encrypted result and serves it after PDF signature validation", () => {
    assert.ok(workerSubmit.includes("'pdf_base64'"));
    assert.ok(workerSubmit.includes("output.pdfBase64 = clean"));
    assert.ok(workerDetails.includes("data.pdfBase64"));
    assert.ok(workerDetails.includes("binary[0] !== 0x25"));
    assert.ok(workerDetails.includes("provider_pdf_stored"));
  });

  it("does not contain any retired-provider slip endpoint or download-token fallback", () => {
    assert.ok(!workerSubmit.toLowerCase().includes("hubbu"));
    assert.ok(!workerDetails.toLowerCase().includes("hubbu"));
    assert.ok(!workerDetails.includes("fetchHubbuOfficialSlipPdf"));
  });

  it("retires provider-switch credentials without changing customer financial records", () => {
    assert.ok(retirementMigration.includes("DROP TABLE IF EXISTS provider_api_configurations"));
    assert.ok(!retirementMigration.includes("DELETE FROM wallets"));
    assert.ok(!retirementMigration.includes("DELETE FROM wallet_transactions"));
    assert.ok(!retirementMigration.includes("DELETE FROM verification_requests"));
  });
});

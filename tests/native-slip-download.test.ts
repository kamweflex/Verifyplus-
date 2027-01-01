import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");

describe("native verification slip download safety", () => {
  it("scopes PDF retrieval to the authenticated owner and successful verification", () => {
    const start = source.indexOf("// Owner-scoped official PDF slip download from encrypted D1 result data.");
    const end = source.indexOf("  return null;", start);
    assert.ok(start >= 0);
    assert.ok(end > start);
    const handler = source.slice(start, end);
    assert.ok(handler.includes("getAuthenticatedUser(request, db)"));
    assert.ok(handler.includes("WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1"));
    assert.ok(handler.includes("String(row.status) !== 'succeeded'"));
  });

  it("enforces retention, decrypts stored result data, and validates the PDF signature", () => {
    const start = source.indexOf("// Owner-scoped official PDF slip download from encrypted D1 result data.");
    const end = source.indexOf("  return null;", start);
    const handler = source.slice(start, end);
    assert.ok(handler.includes("decryptSecretValue(encrypted, env.ENCRYPTION_KEY)"));
    assert.ok(handler.includes("expiry <= Date.now()"));
    assert.ok(handler.includes("binary[0] !== 0x25"));
    assert.ok(handler.includes("'Cache-Control': 'no-store, private'"));
  });

  it("fails closed when an official PDF is unavailable instead of fabricating a document", () => {
    const start = source.indexOf("// Owner-scoped official PDF slip download from encrypted D1 result data.");
    const end = source.indexOf("  return null;", start);
    const handler = source.slice(start, end);
    assert.ok(handler.includes("The provider did not store a PDF or a documented Hubbu download reference for this verification."));
    assert.ok(handler.includes("if (!downloadReference)"));
    assert.ok(!handler.includes("fetch("));
  });

  it("allows administrators with verifications:read to inspect request details and download stored official PDFs", () => {
    assert.ok(source.includes("const adminVerificationDetailMatch"));
    assert.ok(source.includes("!user.admin.permissions.includes('verifications:read')"));
    assert.ok(source.includes("(customer|admin)") && source.includes("verifications") && source.includes("slip$/"));
    assert.ok(source.includes("const adminQuery ="));
    assert.ok(source.includes("delete result.pdfBase64"));
    assert.ok(source.includes("delete result.slipBase64"));
    assert.ok(source.includes("const withinRetention = Number.isFinite(expiry) && expiry > Date.now();"));
  });

  it("shows safe admin-only booleans for stored provider slip metadata without exposing tokens or URLs", () => {
    assert.ok(source.includes("let hasProviderSlipReference = false"));
    assert.ok(source.includes("let hasStoredProviderPdf = false"));
    assert.ok(source.includes("hasProviderSlipReference = (typeof stored.__providerSlipFileToken"));
    assert.ok(source.includes("hasStoredProviderPdf = (typeof stored.pdfBase64"));
    assert.ok(source.includes("hasProviderSlipReference,"));
    assert.ok(source.includes("hasStoredProviderPdf,"));
    assert.ok(source.includes("delete result.__providerSlipFileToken"));
    assert.ok(source.includes("delete result.__providerSlipDownloadUrl"));
  });


  it("reports only non-sensitive provider slip token diagnostics", () => {
    assert.ok(source.includes("providerSlipTokenLength"));
    assert.ok(source.includes("providerSlipTokenFormat"));
    assert.ok(source.includes("providerSlipReferenceKind"));
    assert.ok(source.includes("'base64url' | 'standard-base64' | 'other' | 'unknown'"));
    assert.ok(source.includes("providerSlipTokenLength,"));
    assert.ok(source.includes("providerSlipTokenFormat,"));
    assert.ok(source.includes("providerSlipReferenceKind,"));
    assert.ok(!source.includes("providerSlipToken: storedToken"));
  });

});

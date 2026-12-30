import { describe, it, expect } from "bun:test";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");

describe("native verification slip download safety", () => {
  it("scopes PDF retrieval to the authenticated owner and successful verification", () => {
    const start = source.indexOf("// Owner-scoped official PDF slip download from encrypted D1 result data.");
    const end = source.indexOf("  return null;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const handler = source.slice(start, end);
    expect(handler).toContain("getAuthenticatedUser(request, db)");
    expect(handler).toContain("WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1");
    expect(handler).toContain("String(row.status) !== 'succeeded'");
  });

  it("enforces retention, decrypts stored result data, and validates the PDF signature", () => {
    const start = source.indexOf("// Owner-scoped official PDF slip download from encrypted D1 result data.");
    const end = source.indexOf("  return null;", start);
    const handler = source.slice(start, end);
    expect(handler).toContain("decryptSecretValue(encrypted, env.ENCRYPTION_KEY)");
    expect(handler).toContain("expiry <= Date.now()");
    expect(handler).toContain("binary[0] !== 0x25");
    expect(handler).toContain("'Cache-Control': 'no-store, private'");
  });

  it("fails closed when an official PDF is unavailable instead of fabricating a document", () => {
    const start = source.indexOf("// Owner-scoped official PDF slip download from encrypted D1 result data.");
    const end = source.indexOf("  return null;", start);
    const handler = source.slice(start, end);
    expect(handler).toContain("The official PDF is not stored for this verification.");
    expect(handler).toContain("return json({ error: 'The official PDF is not stored for this verification. Retry through the supported provider retrieval workflow.' }, 503)");
    expect(handler).not.toContain("fetch(");
  });
});

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1ExtendedRoutes.ts", import.meta.url), "utf8");

describe("native customer API-key safeguards", () => {
  it("requires an authenticated user for list, create, and revoke", () => {
    const start = source.indexOf("// Developer API Keys");
    const end = source.indexOf("// Silence unused env warning", start);
    assert.ok(start >= 0 && end > start);
    const handlers = source.slice(start, end);
    assert.equal((handlers.match(/getAuthenticatedUser\(request, db\)/g) || []).length, 3);
    assert.ok(handlers.includes("method === 'GET' && path === '/api/customer/api-keys'"));
    assert.ok(handlers.includes("method === 'POST' && path === '/api/customer/api-keys'"));
    assert.ok(handlers.includes("method === 'DELETE'"));
  });

  it("stores only a hash and prefix, never the raw secret", () => {
    const start = source.indexOf("if (method === 'POST' && path === '/api/customer/api-keys')");
    const end = source.indexOf("const delKeyMatch", start);
    assert.ok(start >= 0 && end > start);
    const createHandler = source.slice(start, end);
    assert.ok(createHandler.includes("const keyHash = sha256Hex(rawKey)"));
    assert.ok(createHandler.includes("key_hash"));
    assert.ok(createHandler.includes("secretKey: rawKey"));
    assert.ok(!/INSERT INTO customer_api_keys[^'`]*\brawKey\b/s.test(createHandler),
      "raw API key must not be persisted");
  });

  it("does not expose key hashes or full secrets in list results", () => {
    const start = source.indexOf("if (method === 'GET' && path === '/api/customer/api-keys')");
    const end = source.indexOf("if (method === 'POST' && path === '/api/customer/api-keys')", start);
    assert.ok(start >= 0 && end > start);
    const listHandler = source.slice(start, end);
    assert.ok(listHandler.includes("keyPrefix: String(k.key_prefix)"));
    assert.ok(!listHandler.includes("key_hash"));
    assert.ok(!listHandler.includes("secretKey"));
  });

  it("scopes revocation to both key ID and authenticated owner", () => {
    const start = source.indexOf("const delKeyMatch");
    const end = source.indexOf("// Silence unused env warning", start);
    assert.ok(start >= 0 && end > start);
    const revokeHandler = source.slice(start, end);
    assert.ok(revokeHandler.includes("DELETE FROM customer_api_keys WHERE id = ? AND user_id = ?"));
    assert.ok(revokeHandler.includes(".bind(Number(delKeyMatch[1]), user.id)"));
  });

  it("validates key names and generates high-entropy prefixed secrets", () => {
    const start = source.indexOf("if (method === 'POST' && path === '/api/customer/api-keys')");
    const end = source.indexOf("const delKeyMatch", start);
    const createHandler = source.slice(start, end);
    assert.ok(createHandler.includes("name.length < 2 || name.length > 80"));
    assert.ok(createHandler.includes("nt_live_"));
    assert.ok(createHandler.includes("crypto.randomBytes(24)"));
    assert.ok(createHandler.includes("keyPrefix"));
    assert.ok(createHandler.includes("201"));
    assert.ok(createHandler.includes("Copy it now"));
  });
});

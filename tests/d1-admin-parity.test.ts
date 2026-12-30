import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../cloudflare/d1AdminRoutes.ts", import.meta.url), "utf8");

describe("native D1 admin workflow parity safeguards", () => {
  it("requires customer-management permission before sending admin messages", () => {
    const start = route.indexOf("path === '/api/admin/notifications/send'");
    const end = route.indexOf("// POST /api/admin/notifications/work-order-reviewed", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("requireAdminUser('customers:manage')"));
    assert.ok(block.includes("account_role = 'customer'"));
    assert.ok(block.includes("messageLength"));
    assert.ok(block.includes("admin.notification_sent"));
  });

  it("supports only bounded notification payloads and known notification types", () => {
    const start = route.indexOf("path === '/api/admin/notifications/send'");
    const end = route.indexOf("// POST /api/admin/notifications/work-order-reviewed", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("titleInput.length < 2"));
    assert.ok(block.includes("titleInput.length > 100"));
    assert.ok(block.includes("message.length > 600"));
    assert.ok(block.includes("['info', 'success', 'warning']"));
  });

  it("restricts work-order notification clearing to the authenticated administrator", () => {
    const start = route.indexOf("path === '/api/admin/notifications/work-order-reviewed'");
    const end = route.indexOf("// GET / PUT /api/admin/theme", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("requireAdminUser()"));
    assert.ok(block.includes("WHERE user_id = ?"));
    assert.ok(block.includes("VER-[A-Z0-9-]"));
  });

  it("exposes administrator directory and candidates only to admins:manage", () => {
    const start = route.indexOf("path === '/api/admin/admins'");
    const end = route.indexOf("// Admin notifications", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("requireAdminUser('admins:manage')"));
    assert.ok(block.includes("role_permissions"));
    assert.ok(block.includes("path === '/api/admin/admins/candidates'"));
    assert.ok(block.includes("account_role <> 'admin'"));
  });
});

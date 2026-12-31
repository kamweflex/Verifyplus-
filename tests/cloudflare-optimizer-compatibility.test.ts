import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const panel = readFileSync(new URL("../src/components/SiteOptimizerPanel.tsx", import.meta.url), "utf8");
const admin = readFileSync(new URL("../cloudflare/d1AdminRoutes.ts", import.meta.url), "utf8");
const worker = readFileSync(new URL("../cloudflare/worker.ts", import.meta.url), "utf8");

describe("Cloudflare asset optimizer compatibility", () => {
  it("explains the Worker limitation instead of presenting an unported endpoint as a working optimizer", () => {
    assert.ok(panel.includes("err instanceof ApiError && err.status === 501"));
    assert.ok(panel.includes("Image optimization is unavailable on this Cloudflare Worker."));
    assert.ok(panel.includes("Worker static assets are read-only"));
    assert.ok(panel.includes("existing images remain unchanged"));
    assert.ok(panel.includes("Filesystem scanning is unavailable on Workers"));
    assert.ok(panel.includes("In-place optimization is disabled on this Worker"));
    assert.ok(panel.includes("In-place image compression requires a filesystem-backed host"));
    assert.ok(panel.includes("disabled={optimizerUnavailable || busy || loading || visibleImages.length === 0}"));
    assert.ok(panel.includes("disabled={optimizerUnavailable || busy}"));
    assert.ok(panel.includes("disabled={optimizerUnavailable}"));
  });

  it("accepts the optional optimizer as disabled on Workers and keeps its controls unavailable", () => {
    assert.ok(admin.includes("admin_asset_optimizer"));
    assert.ok(admin.includes("passed: true, detail: 'Optional admin in-place optimization is intentionally disabled on Workers"));
    assert.ok(admin.includes("Use build-time image optimization"));
    assert.ok(panel.includes("disabled={optimizerUnavailable || busy || loading || visibleImages.length === 0}"));
    assert.ok(panel.includes("disabled={optimizerUnavailable || busy}"));
    assert.ok(panel.includes("disabled={optimizerUnavailable}"));
  });

  it("does not configure or invoke a legacy backend proxy", () => {
    assert.ok(worker.includes("Route ${request.method.toUpperCase()} ${requestUrl.pathname} is not yet ported"));
    assert.ok(worker.includes("Legacy backend proxying is disabled"));
    assert.ok(!worker.includes("BACKEND_ORIGIN"));
    assert.ok(!worker.includes("fetch(targetUrl"));
  });
});

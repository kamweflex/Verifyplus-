import { describe, it } from "node:test";
import assert from "node:assert/strict";
import worker, { getCookieMutationCsrfError } from "../cloudflare/worker.ts";

const endpoint = new URL("https://preview.verifyplus.example/api/customer/wallet/initialize-funding");

describe("cookie-authenticated API CSRF protection", () => {
  it("rejects cookie mutations without an Origin header", () => {
    const request = new Request(endpoint, {
      method: "POST",
      headers: { Cookie: "nt_session=session-value" },
    });
    assert.match(getCookieMutationCsrfError(request, endpoint) || "", /same-origin/i);
  });

  it("rejects cross-origin cookie mutations", () => {
    const request = new Request(endpoint, {
      method: "POST",
      headers: {
        Cookie: "nt_session=session-value",
        Origin: "https://attacker.example",
        "X-Requested-With": "Verify Plus",
      },
    });
    assert.match(getCookieMutationCsrfError(request, endpoint) || "", /cross-origin/i);
  });

  it("requires the application request-verification header for cookie mutations", () => {
    const request = new Request(endpoint, {
      method: "PATCH",
      headers: {
        Cookie: "nt_session=session-value",
        Origin: endpoint.origin,
      },
    });
    assert.match(getCookieMutationCsrfError(request, endpoint) || "", /request-verification/i);
  });

  it("allows a same-origin cookie mutation with the required header", () => {
    const request = new Request(endpoint, {
      method: "POST",
      headers: {
        Cookie: "nt_session=session-value",
        Origin: endpoint.origin,
        "X-Requested-With": "Verify Plus",
        "Sec-Fetch-Site": "same-origin",
      },
    });
    assert.equal(getCookieMutationCsrfError(request, endpoint), null);
  });

  it("does not impose cookie CSRF headers on bearer-authenticated API clients", () => {
    const request = new Request(endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer opaque-api-session",
      },
    });
    assert.equal(getCookieMutationCsrfError(request, endpoint), null);
  });

  it("does not interfere with signed payment webhooks or developer API key routes", () => {
    const webhook = new URL("https://preview.verifyplus.example/api/webhooks/payments");
    const developer = new URL("https://preview.verifyplus.example/api/v1/verify");
    const webhookRequest = new Request(webhook, {
      method: "POST",
      headers: { Origin: "https://paystack.co" },
    });
    const developerRequest = new Request(developer, { method: "POST" });
    assert.equal(getCookieMutationCsrfError(webhookRequest, webhook), null);
    assert.equal(getCookieMutationCsrfError(developerRequest, developer), null);
  });

  it("does not affect read-only requests", () => {
    const request = new Request(endpoint, {
      method: "GET",
      headers: { Cookie: "nt_session=session-value" },
    });
    assert.equal(getCookieMutationCsrfError(request, endpoint), null);
  });
});


describe("native Cloudflare-only API routing", () => {
  it("does not proxy unported API routes even when a legacy backend origin is present", async () => {
    const originalFetch = globalThis.fetch;
    let upstreamRequested = false;
    globalThis.fetch = (async () => {
      upstreamRequested = true;
      throw new Error("Legacy backend must not be contacted.");
    }) as typeof fetch;

    try {
      const request = new Request("https://verifyplus.com.ng/api/__unported_route_test");
      const env = {
        ASSETS: { fetch: async () => new Response("asset") },
        BACKEND_ORIGIN: "https://legacy-backend.example",
      };
      const response = await worker.fetch(request, env as never);
      assert.equal(response.status, 501);
      assert.equal(upstreamRequested, false);
      const payload = await response.json() as { error?: string };
      assert.match(payload.error || "", /legacy backend proxying is disabled/i);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

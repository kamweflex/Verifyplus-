import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getCookieMutationCsrfError } from "../cloudflare/worker.ts";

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

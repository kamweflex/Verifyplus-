import { handleD1ApiRequest, type D1Database, type WorkerApiEnv } from './d1Api.ts';
import { runScheduledVerifyPlatformReconciliation } from './d1MegadataRoutes.ts';

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface Env extends WorkerApiEnv {
  ASSETS: AssetsBinding;
  DB?: D1Database;
}

function jsonError(message: string, status: number, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

/**
 * Protect cookie-authenticated browser mutations from cross-site request forgery.
 * Bearer-authenticated integrations do not rely on ambient browser cookies and are
 * intentionally exempt. Signed Paystack webhooks and the API-key developer API
 * have their own authentication contracts.
 */
export function getCookieMutationCsrfError(request: Request, requestUrl: URL): string | null {
  const method = request.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return null;

  const path = requestUrl.pathname;
  if (path === '/api/webhooks/payments' || path === '/api/v1' || path.startsWith('/api/v1/')) return null;

  const authorization = request.headers.get('authorization') || '';
  const hasBearerToken = /^Bearer\s+\S+/i.test(authorization);
  const cookieHeader = request.headers.get('cookie') || '';
  const sessionCookie = cookieHeader.match(/(?:^|;)\s*nt_session=([^;]*)/);
  const hasSessionCookie = Boolean(sessionCookie?.[1]?.trim());

  const origin = request.headers.get('origin');
  if (origin && origin !== requestUrl.origin) {
    return 'Cross-origin API mutations are not allowed.';
  }

  if (!hasSessionCookie || hasBearerToken) return null;

  if (!origin || origin !== requestUrl.origin) {
    return 'A matching same-origin header is required for cookie-authenticated changes.';
  }
  if (request.headers.get('x-requested-with') !== 'Verify Plus') {
    return 'The required request-verification header is missing.';
  }
  if ((request.headers.get('sec-fetch-site') || '').toLowerCase() === 'cross-site') {
    return 'Cross-site cookie-authenticated changes are not allowed.';
  }

  return null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestUrl = new URL(request.url);
    const isApiRequest = requestUrl.pathname === '/api' || requestUrl.pathname.startsWith('/api/');

    if (!isApiRequest) {
      return env.ASSETS.fetch(request);
    }

    const csrfError = getCookieMutationCsrfError(request, requestUrl);
    if (csrfError) {
      return jsonError(csrfError, 403);
    }

    // All API traffic must be handled by native Cloudflare Worker + D1 routes.
    // Never proxy requests to a legacy backend, even if an old dashboard secret remains.
    const d1Response = await handleD1ApiRequest(request, env);
    if (d1Response) return d1Response;

    return jsonError(
      `Route ${request.method.toUpperCase()} ${requestUrl.pathname} is not yet ported to native Cloudflare D1. Legacy backend proxying is disabled.`,
      501,
      { 'X-VerifyPlus-Config-Error': '1' },
    );
  },

  // Keep the persistent authentication throttle table bounded without touching
  // sessions, wallets, or customer verification records.
  async scheduled(_controller: { cron: string; scheduledTime: number }, env: Env): Promise<void> {
    if (!env.DB) return;
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    await env.DB.prepare('DELETE FROM auth_rate_limits WHERE updated_at < ?').bind(cutoff).run();

    // Explicitly opt-in only after migration 0017 is applied and the processor is approved.
    if (env.VERIFYPLATFORM_RECONCILIATION_ENABLED === 'true') {
      await runScheduledVerifyPlatformReconciliation(env.DB, env, 20);
    }
  },
};

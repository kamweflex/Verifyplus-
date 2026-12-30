import { handleD1ApiRequest, type D1Database, type WorkerApiEnv } from './d1Api.ts';

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface Env extends WorkerApiEnv {
  ASSETS: AssetsBinding;
  DB?: D1Database;
  BACKEND_ORIGIN?: string;
}

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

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

function validateBackendOrigin(rawOrigin: string | undefined, requestUrl: URL): { ok: true; origin: string } | { ok: false; error: string } {
  const trimmed = (rawOrigin || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return {
      ok: false,
      error: 'This API route is not yet migrated to native Cloudflare D1. Set BACKEND_ORIGIN temporarily or port this endpoint into cloudflare/d1Api.ts.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'BACKEND_ORIGIN is not a valid HTTPS origin.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'BACKEND_ORIGIN must use HTTPS.' };
  }

  if (parsed.username || parsed.password || parsed.search || parsed.hash || (parsed.pathname && parsed.pathname !== '/')) {
    return { ok: false, error: 'BACKEND_ORIGIN must be an origin only (no path, query, credentials, or hash).' };
  }

  if (parsed.hostname.toLowerCase() === requestUrl.hostname.toLowerCase()) {
    return { ok: false, error: 'BACKEND_ORIGIN cannot point to the same hostname as this Cloudflare Worker.' };
  }

  return { ok: true, origin: parsed.origin };
}

function copyRequestHeaders(incoming: Request, requestUrl: URL): Headers {
  const headers = new Headers();
  incoming.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });
  headers.set('X-Forwarded-Proto', requestUrl.protocol.replace(':', ''));
  headers.set('X-Forwarded-Host', requestUrl.host);

  const cfConnectingIp = incoming.headers.get('cf-connecting-ip');
  if (cfConnectingIp) {
    const existing = incoming.headers.get('x-forwarded-for');
    headers.set('X-Forwarded-For', existing ? `${cfConnectingIp}, ${existing}` : cfConnectingIp);
  }
  return headers;
}

function copyResponseHeaders(upstream: Response): Headers {
  const headers = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (!HOP_BY_HOP_HEADERS.has(lower) && lower !== 'set-cookie') {
      headers.set(key, value);
    }
  });

  const maybeGetSetCookie = (upstream.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  if (typeof maybeGetSetCookie === 'function') {
    for (const cookie of maybeGetSetCookie.call(upstream.headers)) {
      headers.append('Set-Cookie', cookie);
    }
  } else {
    const singleCookie = upstream.headers.get('set-cookie');
    if (singleCookie) headers.append('Set-Cookie', singleCookie);
  }
  return headers;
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

    // 1. Handle native Cloudflare Workers + D1 API routes first (no external API needed)
    const d1Response = await handleD1ApiRequest(request, env);
    if (d1Response) {
      return d1Response;
    }

    // 2. For legacy Express routes not yet ported to D1: proxy if BACKEND_ORIGIN is set,
    // otherwise return a clear 501 JSON response.
    if (!(env.BACKEND_ORIGIN || '').trim()) {
      return jsonError(
        `Route ${request.method.toUpperCase()} ${requestUrl.pathname} is not yet ported to native Cloudflare D1.`,
        501,
        { 'X-VerifyPlus-Config-Error': '1' },
      );
    }

    const backend = validateBackendOrigin(env.BACKEND_ORIGIN, requestUrl);
    if (!backend.ok) {
      return jsonError(backend.error, 503, { 'X-VerifyPlus-Config-Error': '1' });
    }

    const targetUrl = `${backend.origin}${requestUrl.pathname}${requestUrl.search}`;
    const method = request.method.toUpperCase();
    const body = method !== 'GET' && method !== 'HEAD' ? await request.arrayBuffer() : undefined;

    try {
      const upstream = await fetch(targetUrl, {
        method,
        headers: copyRequestHeaders(request, requestUrl),
        body,
        redirect: 'manual',
      });
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: copyResponseHeaders(upstream),
      });
    } catch {
      return jsonError('Unable to reach the configured fallback backend API.', 502);
    }
  },

  // Keep the persistent authentication throttle table bounded without touching
  // sessions, wallets, payments, or customer verification records.
  async scheduled(_controller: { cron: string; scheduledTime: number }, env: Env): Promise<void> {
    if (!env.DB) return;
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    await env.DB.prepare('DELETE FROM auth_rate_limits WHERE updated_at < ?').bind(cutoff).run();
  },
};

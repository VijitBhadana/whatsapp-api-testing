import type { NextRequest } from 'next/server';

/**
 * Server-side proxy: browser -> /api/backend/* -> NestJS /api/*
 *
 * The backend API key lives only in the Next.js server environment and is
 * attached here, so it is never shipped to the browser. Only an explicit
 * allow-list of backend routes can be reached through the proxy.
 * Works for JSON and for the Server-Sent Events stream (body is piped through).
 */
export const dynamic = 'force-dynamic';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';
const BACKEND_API_KEY = process.env.BACKEND_API_KEY ?? '';

const ALLOWED_ROUTES: Array<{ method: string; pattern: RegExp }> = [
  { method: 'GET', pattern: /^health$/ },
  { method: 'GET', pattern: /^health\/whatsapp$/ },
  { method: 'GET', pattern: /^events\/stream$/ },
  { method: 'GET', pattern: /^conversations$/ },
  { method: 'GET', pattern: /^conversations\/\d{6,15}\/messages$/ },
  { method: 'GET', pattern: /^messages\/[0-9a-f-]{36}$/ },
  { method: 'GET', pattern: /^webhook-events$/ },
  { method: 'POST', pattern: /^messages\/(text|template|image)$/ },
];

async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const route = path.map(encodeURIComponent).join('/');

  if (!ALLOWED_ROUTES.some((r) => r.method === req.method && r.pattern.test(route))) {
    return Response.json({ statusCode: 404, message: 'Not found' }, { status: 404 });
  }
  if (!BACKEND_API_KEY) {
    return Response.json(
      { statusCode: 500, message: 'BACKEND_API_KEY is not set in frontend/.env.local' },
      { status: 500 },
    );
  }

  const target = new URL(`/api/${route}`, BACKEND_URL);
  target.search = req.nextUrl.search;

  const headers = new Headers({ 'x-api-key': BACKEND_API_KEY });
  const accept = req.headers.get('accept');
  const contentType = req.headers.get('content-type');
  if (accept) headers.set('accept', accept);
  if (contentType) headers.set('content-type', contentType);

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      body: req.method === 'GET' ? undefined : await req.text(),
      signal: req.signal, // closes the upstream SSE connection when the browser disconnects
      cache: 'no-store',
    });
  } catch {
    return Response.json(
      { statusCode: 502, message: `Backend is not reachable at ${BACKEND_URL}. Is it running?` },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers();
  const upstreamType = upstream.headers.get('content-type');
  if (upstreamType) responseHeaders.set('content-type', upstreamType);
  if (upstreamType?.includes('text/event-stream')) {
    responseHeaders.set('cache-control', 'no-cache, no-transform');
    responseHeaders.set('connection', 'keep-alive');
    responseHeaders.set('x-accel-buffering', 'no');
  } else {
    responseHeaders.set('cache-control', 'no-store');
  }

  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export { proxy as GET, proxy as POST };

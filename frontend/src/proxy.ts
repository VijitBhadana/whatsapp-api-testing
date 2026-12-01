import { NextResponse, type NextRequest } from 'next/server';

/**
 * Optional HTTP Basic auth for the whole dashboard (user "admin").
 * Enabled only when DASHBOARD_PASSWORD is set — recommended for any public
 * deployment, because the dashboard can send WhatsApp messages.
 */
export function proxy(request: NextRequest) {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) return NextResponse.next();

  const header = request.headers.get('authorization') ?? '';
  if (header.startsWith('Basic ')) {
    const [user, pass] = atob(header.slice(6)).split(':');
    if (user === 'admin' && pass === password) return NextResponse.next();
  }

  return new NextResponse('Authentication required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="WhatsApp Dashboard", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

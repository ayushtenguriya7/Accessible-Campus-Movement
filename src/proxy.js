import { NextResponse } from 'next/server';
import { COOKIE_NAME, verifyToken } from '@/lib/auth';

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(COOKIE_NAME)?.value;
  const user = await verifyToken(token);

  // 1. Authorization for admin API routes: must be logged in as estate_staff
  if (pathname.startsWith('/api/admin')) {
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'estate_staff') {
      return NextResponse.json(
        { error: 'Only estate staff can access admin routes.' },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  // 2. Authentication for dashboard pages: redirect to login (/) if not logged in
  if (pathname.startsWith('/dashboard') && !user) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // 3. Redirect already logged-in users from login page (/) to /dashboard
  if (pathname === '/' && user) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/dashboard/:path*', '/api/admin/:path*'],
};

\
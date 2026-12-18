import { NextResponse } from 'next/server';
import { SUPER_ADMIN_COOKIE_NAME } from '@/lib/auth/superAdminSession';

export async function POST(request: Request) {
  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.url.startsWith('https://');

  const response = NextResponse.json({ success: true });
  response.cookies.set(SUPER_ADMIN_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: isHttps,
  });
  return response;
}

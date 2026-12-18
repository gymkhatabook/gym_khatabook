import { NextResponse } from 'next/server';
import {
  SUPER_ADMIN_COOKIE_NAME,
  SUPER_ADMIN_SESSION_TTL_SECONDS,
  createSuperAdminSessionToken,
  getConfiguredSuperAdminId,
  verifySuperAdminCredentials,
} from '@/lib/auth/superAdminSession';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      adminId?: string;
      password?: string;
    };

    const adminId = body.adminId?.trim() ?? '';
    const password = body.password ?? '';

    if (!adminId || !password) {
      return NextResponse.json(
        { error: 'Please enter both Super Admin ID and Password.' },
        { status: 400 }
      );
    }

    const isValid = await verifySuperAdminCredentials(adminId, password);
    if (!isValid) {
      return NextResponse.json(
        { error: 'Invalid Super Admin ID or Password.' },
        { status: 401 }
      );
    }

    const token = await createSuperAdminSessionToken(getConfiguredSuperAdminId());
    const response = NextResponse.json({ success: true });

    const isHttps =
      request.headers.get('x-forwarded-proto') === 'https' ||
      request.url.startsWith('https://');

    response.cookies.set(SUPER_ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SUPER_ADMIN_SESSION_TTL_SECONDS,
      secure: isHttps,
    });

    return response;
  } catch (error) {
    console.error('Super Admin login error:', error);
    return NextResponse.json(
      { error: 'Unable to authenticate Super Admin right now.' },
      { status: 500 }
    );
  }
}

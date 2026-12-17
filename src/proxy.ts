import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  SUPER_ADMIN_COOKIE_NAME,
  verifySuperAdminSessionToken,
} from '@/lib/auth/superAdminSession';
import { isSuperAdminEmail } from '@/lib/utils/gym';

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // 1. Check Super Admin signed HttpOnly session first (bypasses gyms & email verification checks)
  const superAdminToken = request.cookies.get(SUPER_ADMIN_COOKIE_NAME)?.value;
  const superAdminSession = await verifySuperAdminSessionToken(superAdminToken);

  if (superAdminSession) {
    if (!pathname.startsWith('/super-admin')) {
      const adminUrl = request.nextUrl.clone();
      adminUrl.pathname = '/super-admin';
      adminUrl.search = '';
      return NextResponse.redirect(adminUrl);
    }
    return NextResponse.next({
      request: {
        headers: request.headers,
      },
    });
  }

  // Fast-path: if no Supabase auth cookies exist, redirect immediately without any network call
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'));

  if (!hasSupabaseCookie) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/auth';
    redirectUrl.searchParams.set('tab', 'login');
    redirectUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(redirectUrl);
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Always verify authenticity via supabase.auth.getUser() instead of trusting getSession().user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/auth';
    redirectUrl.searchParams.set('tab', 'login');
    redirectUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(redirectUrl);
  }

  const isSupabaseSuperAdmin = isSuperAdminEmail(user.email);

  if (isSupabaseSuperAdmin && !pathname.startsWith('/super-admin')) {
    const adminUrl = request.nextUrl.clone();
    adminUrl.pathname = '/super-admin';
    adminUrl.search = '';
    return NextResponse.redirect(adminUrl);
  }

  // Normal gym owners cannot access /super-admin
  if (!isSupabaseSuperAdmin && pathname.startsWith('/super-admin')) {
    const dashUrl = request.nextUrl.clone();
    dashUrl.pathname = '/dashboard';
    dashUrl.search = '';
    return NextResponse.redirect(dashUrl);
  }

  return response;
}

// Strictly match only protected app routes; static assets (/logo.png, /favicon.png, /_next/*, CSS, fonts) and public routes bypass proxy completely.
export const config = {
  matcher: ['/dashboard/:path*', '/super-admin/:path*', '/subscription-expired/:path*'],
};

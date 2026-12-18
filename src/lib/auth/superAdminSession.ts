import { cookies } from 'next/headers';

export const SUPER_ADMIN_COOKIE_NAME = 'gkb_super_admin';
export const SUPER_ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

interface SuperAdminPayload {
  adminId: string;
  role: 'super_admin';
  exp: number;
}

export function getConfiguredSuperAdminId(): string {
  return (process.env.SUPER_ADMIN_ID?.trim() || 'gymkhatabooksuperadmin').toLowerCase();
}

function getConfiguredSuperAdminPassword(): string {
  return process.env.SUPER_ADMIN_PASSWORD?.trim() || 'Victus@2024#GymKhataBook';
}

function getSigningSecret(): string {
  return (
    process.env.SUPER_ADMIN_COOKIE_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    getConfiguredSuperAdminPassword() ||
    'gym-khatabook-super-admin-fallback'
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded =
      str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function constantTimeEqualStrings(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  return constantTimeEqualBytes(new Uint8Array(hashA), new Uint8Array(hashB));
}

async function signString(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(getSigningSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return toBase64Url(new Uint8Array(sigBuffer));
}

export async function verifySuperAdminCredentials(
  inputId: string,
  inputPassword: string
): Promise<boolean> {
  const normalizedId = inputId.trim().toLowerCase();
  const expectedId = getConfiguredSuperAdminId();
  const expectedPassword = getConfiguredSuperAdminPassword();

  const [idMatches, passwordMatches] = await Promise.all([
    constantTimeEqualStrings(normalizedId, expectedId),
    constantTimeEqualStrings(inputPassword, expectedPassword),
  ]);

  return idMatches && passwordMatches;
}

export async function createSuperAdminSessionToken(adminId: string): Promise<string> {
  const payload: SuperAdminPayload = {
    adminId: adminId.trim().toLowerCase(),
    role: 'super_admin',
    exp: Date.now() + SUPER_ADMIN_SESSION_TTL_SECONDS * 1000,
  };
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await signString(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export async function verifySuperAdminSessionToken(
  token: string | undefined | null
): Promise<SuperAdminPayload | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = await signString(encodedPayload);
  const encoder = new TextEncoder();
  if (!constantTimeEqualBytes(encoder.encode(providedSig), encoder.encode(expectedSig))) {
    return null;
  }

  const decodedBytes = fromBase64Url(encodedPayload);
  if (!decodedBytes) return null;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(decodedBytes)) as SuperAdminPayload;
    if (
      parsed.role !== 'super_admin' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now() ||
      parsed.adminId.trim().toLowerCase() !== getConfiguredSuperAdminId()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getSuperAdminSessionFromCookies(): Promise<SuperAdminPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SUPER_ADMIN_COOKIE_NAME)?.value;
  return verifySuperAdminSessionToken(token);
}

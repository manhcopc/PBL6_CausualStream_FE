import { appConfig } from '@/infrastructure/config/appConfig';

export interface LocalIdentity { email: string; csrf_token: string }
export interface LocalAuthConfig { registration_enabled: boolean; password_reset_enabled: boolean }

let csrfToken: string | null = null;

export const getLocalCsrfToken = () => csrfToken;
export function clearLocalCsrfToken(): void { csrfToken = null; }

interface ErrorEnvelope { error?: { code?: string; message?: string } }

async function authRequest<T>(path: string, method = 'GET', body?: object, csrf = false): Promise<T> {
  const response = await fetch(`${appConfig.apiBaseUrl}/api/v1/auth${path}`, {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(csrf && csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json() as T & ErrorEnvelope;
  if (!response.ok) throw new Error(result.error?.message ?? 'Không thể kết nối tới Backend.');
  return result;
}

export async function localAuthConfig(): Promise<LocalAuthConfig> {
  return authRequest<LocalAuthConfig>('/config');
}

export async function localMe(): Promise<LocalIdentity> {
  const identity = await authRequest<LocalIdentity>('/me');
  csrfToken = identity.csrf_token;
  return identity;
}

export async function localLogin(email: string, password: string): Promise<LocalIdentity> {
  const identity = await authRequest<LocalIdentity>('/login', 'POST', { email, password });
  csrfToken = identity.csrf_token;
  return identity;
}

export async function localLogout(): Promise<void> {
  try { await authRequest('/logout', 'POST', undefined, true); }
  finally { csrfToken = null; }
}

export async function localRegister(email: string): Promise<void> {
  await authRequest('/register', 'POST', { email });
}

export async function localVerifyEmail(token: string, password: string): Promise<void> {
  await authRequest('/verify-email', 'POST', { token, password });
}

export async function localRequestPasswordReset(email: string): Promise<void> {
  await authRequest('/password-reset/request', 'POST', { email });
}

export async function localConfirmPasswordReset(token: string, password: string): Promise<void> {
  await authRequest('/password-reset/confirm', 'POST', { token, password });
}

import * as SecureStore from 'expo-secure-store';
import { API_URL } from './config';
import type { AdminStats, Claim, Handover, PublicUser } from './shared';

const TOKEN_KEY = 'lf_token';

let memoryToken: string | null = null;

export async function loadToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  memoryToken = await SecureStore.getItemAsync(TOKEN_KEY);
  return memoryToken;
}

export async function setToken(token: string | null): Promise<void> {
  memoryToken = token;
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly status?: number) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await loadToken();
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (token) headers.authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError('NETWORK', 'Cannot reach the server. Check your connection.');
  }

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const body = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const err = (body as { error?: { code: string; message: string } } | null)?.error;
    throw new ApiError(err?.code ?? 'INTERNAL', err?.message ?? `Request failed (${res.status})`, res.status);
  }

  return body as T;
}

export const api = {
  health: () => request<{ ok: boolean }>('/api/health'),
  login: (email: string, password: string) =>
    request<{ user: PublicUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (body: { name: string; email: string; password: string; dept?: string }) =>
    request<{ user: PublicUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  me: () => request<{ user: PublicUser | null }>('/api/auth/me'),
  items: (query: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') params.set(k, String(v));
    const qs = params.toString();
    return request<{ items: unknown[]; total: number; page: number; pages: number }>(
      `/api/items${qs ? `?${qs}` : ''}`,
    );
  },
  item: (id: string) => request<unknown>(`/api/items/${id}`),
  handover: (itemId: string) => request<Handover>(`/api/handover/${itemId}`),
  adminStats: () => request<AdminStats>('/api/admin/stats'),
  adminClaims: () => request<{ claims: Claim[] }>('/api/admin/claims'),
  createItem: (body: unknown) =>
    request<{ id: string }>('/api/items', { method: 'POST', body: JSON.stringify(body) }),
  submitClaim: (body: { itemId: string; proof: string }) =>
    request<unknown>('/api/claims', { method: 'POST', body: JSON.stringify(body) }),
  myClaims: () => request<{ claims: Claim[] }>('/api/claims/mine'),
  incomingClaims: () => request<{ claims: Claim[] }>('/api/claims/incoming'),
  approveClaim: (id: string) => request<unknown>(`/api/claims/${id}/approve`, { method: 'POST' }),
  rejectClaim: (id: string) => request<unknown>(`/api/claims/${id}/reject`, { method: 'POST' }),
  registerDevice: (token: string) =>
    request<{ ok: boolean }>('/api/devices', {
      method: 'POST',
      body: JSON.stringify({ token, platform: 'android' }),
    }),
};

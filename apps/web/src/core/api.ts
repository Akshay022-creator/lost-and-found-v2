import type {
  AdminStats, AuthResponse, Claim, ClaimInput, Handover, Item, ItemInput,
  ItemList, ItemQuery, MatchList, Notification, PublicUser, VerifyResult,
} from '@lf/shared';
import type { ErrorCode } from '@lf/shared';

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'NETWORK',
    message: string,
    readonly fields?: Record<string, string[]>,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
  } catch {
    throw new ApiError('NETWORK', 'Cannot reach the server. Check your connection.');
  }

  if (res.status === 204) return undefined as T;

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const body = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const err = (body as { error?: { code: ErrorCode; message: string; fields?: Record<string, string[]> } } | null)?.error;
    throw new ApiError(err?.code ?? 'INTERNAL', err?.message ?? `Request failed (${res.status})`, err?.fields, res.status);
  }

  return body as T;
}

function qs(query: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const str = params.toString();
  return str ? `?${str}` : '';
}

export const api = {
  health: () => request<{ ok: boolean }>('/api/health'),

  register: (body: { name: string; email: string; password: string; dept?: string }) =>
    request<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  me: () => request<{ user: PublicUser | null }>('/api/auth/me'),

  items: (query: Partial<ItemQuery>) => request<ItemList>(`/api/items${qs(query)}`),
  item: (id: string) => request<Item>(`/api/items/${id}`),
  createItem: (body: ItemInput) =>
    request<Item>('/api/items', { method: 'POST', body: JSON.stringify(body) }),
  setStatus: (id: string, status: string) =>
    request<Item>(`/api/items/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteItem: (id: string) => request<{ ok: boolean }>(`/api/items/${id}`, { method: 'DELETE' }),

  submitClaim: (body: ClaimInput) =>
    request<Claim>('/api/claims', { method: 'POST', body: JSON.stringify(body) }),
  myClaims: () => request<{ claims: Claim[] }>('/api/claims/mine'),
  incomingClaims: () => request<{ claims: Claim[] }>('/api/claims/incoming'),
  approveClaim: (id: string) => request<{ itemId: string }>(`/api/claims/${id}/approve`, { method: 'POST' }),
  rejectClaim: (id: string) => request<{ itemId: string }>(`/api/claims/${id}/reject`, { method: 'POST' }),

  handover: (itemId: string) => request<Handover>(`/api/handover/${itemId}`),
  verify: (code: string) => request<VerifyResult>(`/api/verify/${encodeURIComponent(code)}`),
  matchesForItem: (id: string) => request<MatchList>(`/api/items/${id}/matches`),
  matchesForDraft: (body: { type: string; category: string; block: string; title: string; occurredOn: string }) =>
    request<MatchList>('/api/matches', { method: 'POST', body: JSON.stringify(body) }),

  notifications: () => request<{ notifications: Notification[] }>('/api/notifications'),
  markRead: () => request<{ ok: boolean }>('/api/notifications/read', { method: 'POST' }),

  adminStats: () => request<AdminStats>('/api/admin/stats'),
  adminClaims: () => request<{ claims: Claim[] }>('/api/admin/claims'),
  adminUsers: () => request<{ users: PublicUser[] }>('/api/admin/users'),
};

import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { env } from '../env.js';
import { verifySession, type SessionUser } from '../lib/jwt.js';
import { fail } from './errors.js';
import type { AppEnv } from '../types.js';

export const SESSION_COOKIE = 'lf_session';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

/** Accepts either an httpOnly cookie (browser) or a bearer token (Android app). */
export async function readSessionUser(c: Context): Promise<SessionUser | null> {
  const header = c.req.header('authorization') ?? '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const token = bearer || getCookie(c, SESSION_COOKIE) || '';
  if (!token) return null;
  return verifySession(token);
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = await readSessionUser(c);
  if (!user) throw fail.unauthorized();
  c.set('user', user);
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get('user');
  if (!user) throw fail.unauthorized();
  if (user.role !== 'admin') throw fail.forbidden('Admin access required');
  await next();
};

export function setSessionCookie(c: Context, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'Lax',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

/**
 * CSRF defence: state-changing requests must not come from a foreign origin.
 * Native clients send no Origin header and are allowed through.
 */
export const originGuard: MiddlewareHandler = async (c, next) => {
  const method = c.req.method;
  if (method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE') {
    const origin = c.req.header('origin');
    if (origin) {
      const host = c.req.header('host') ?? '';
      const sameHost = origin.endsWith(`//${host}`);
      const allowed = origin === env.appOrigin || sameHost;
      if (!allowed) throw fail.forbidden('Request origin is not allowed');
    }
  }
  await next();
};

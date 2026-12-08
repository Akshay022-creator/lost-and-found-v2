import { Hono } from 'hono';
import { loginSchema, registerSchema } from '@lf/shared';
import type { AppEnv } from '../../types.js';
import { parse } from '../../middleware/errors.js';
import {
  clearSessionCookie, readSessionUser, requireUser, setSessionCookie,
} from '../../middleware/auth.js';
import { getUserById, loginUser, registerUser } from './service.js';

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/register', async (c) => {
  const input = parse(registerSchema, await c.req.json());
  const result = await registerUser(input);
  setSessionCookie(c, result.token);
  return c.json(result, 201);
});

authRoutes.post('/login', async (c) => {
  const input = parse(loginSchema, await c.req.json());
  const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const result = await loginUser(input, ip);
  setSessionCookie(c, result.token);
  return c.json(result);
});

authRoutes.post('/logout', (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get('/me', async (c) => {
  const session = await readSessionUser(c);
  if (!session) return c.json({ user: null });
  const user = await getUserById(session.id);
  return c.json({ user });
});

authRoutes.get('/session', requireUser, (c) => c.json({ user: c.get('user') }));

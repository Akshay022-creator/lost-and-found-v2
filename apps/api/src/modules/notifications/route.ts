import { Hono } from 'hono';
import type { AppEnv } from '../../types.js';
import { requireUser } from '../../middleware/auth.js';
import { listNotifications, markAllRead } from './service.js';

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.get('/', requireUser, async (c) => {
  return c.json({ notifications: await listNotifications(c.get('user').id) });
});

notificationRoutes.post('/read', requireUser, async (c) => {
  await markAllRead(c.get('user').id);
  return c.json({ ok: true });
});

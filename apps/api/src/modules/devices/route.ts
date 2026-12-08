import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import { deviceTokens, getDb } from '@lf/db';
import { deviceTokenSchema } from '@lf/shared';
import type { AppEnv } from '../../types.js';
import { requireUser } from '../../middleware/auth.js';
import { parse } from '../../middleware/errors.js';

export const deviceRoutes = new Hono<AppEnv>();

/** The Android app registers its FCM token here after login. */
deviceRoutes.post('/', requireUser, async (c) => {
  const input = parse(deviceTokenSchema, await c.req.json());
  const db = getDb();
  await db
    .insert(deviceTokens)
    .values({ userId: c.get('user').id, token: input.token, platform: input.platform })
    .onConflictDoUpdate({
      target: deviceTokens.token,
      set: { userId: c.get('user').id, lastSeenAt: new Date() },
    });
  return c.json({ ok: true });
});

deviceRoutes.delete('/', requireUser, async (c) => {
  const input = parse(deviceTokenSchema, await c.req.json());
  const db = getDb();
  await db
    .delete(deviceTokens)
    .where(and(eq(deviceTokens.token, input.token), eq(deviceTokens.userId, c.get('user').id)));
  return c.json({ ok: true });
});

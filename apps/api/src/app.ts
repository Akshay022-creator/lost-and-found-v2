import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { sql } from 'drizzle-orm';
import { getDb } from '@lf/db';
import { assertBootEnv } from './env.js';
import type { AppEnv } from './types.js';
import { errorResponse } from './middleware/errors.js';
import { originGuard } from './middleware/auth.js';
import { authRoutes } from './modules/auth/route.js';
import { itemRoutes } from './modules/items/route.js';
import { claimRoutes } from './modules/claims/route.js';
import { uploadRoutes } from './modules/uploads/route.js';
import { handoverRoutes } from './modules/handover/route.js';
import { adminRoutes } from './modules/admin/route.js';
import { deviceRoutes } from './modules/devices/route.js';
import { notificationRoutes } from './modules/notifications/route.js';
import { matchRoutes } from './modules/matches/route.js';
import { verifyRoutes } from './modules/verify/route.js';
import { imageRoutes } from './modules/images/route.js';

// Fail at cold start rather than silently signing tokens with a default secret.
if (process.env.NODE_ENV !== 'test') {
  assertBootEnv();
}

export const app = new Hono<AppEnv>();

app.use('*', logger());
app.use('*', originGuard);

app.get('/api/health', async (c) => {
  try {
    await getDb().execute(sql`select 1`);
    return c.json({ ok: true, database: 'postgresql' });
  } catch (err) {
    console.error('[health] database unreachable:', err);
    return c.json({ ok: false, database: 'unreachable' }, 503);
  }
});

app.route('/api/auth', authRoutes);
app.route('/api/items', itemRoutes);
app.route('/api/claims', claimRoutes);
app.route('/api/uploads', uploadRoutes);
app.route('/api/handover', handoverRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/devices', deviceRoutes);
app.route('/api/notifications', notificationRoutes);
app.route('/api/matches', matchRoutes);
app.route('/api/verify', verifyRoutes);
app.route('/api/images', imageRoutes);

app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'No such endpoint' } }, 404));

app.onError((err, c) => errorResponse(c, err));

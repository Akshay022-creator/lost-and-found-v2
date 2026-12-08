import { and, desc, eq, isNull } from 'drizzle-orm';
import { deviceTokens, getDb, notifications } from '@lf/db';
import type { Database } from '@lf/db';
import type { Notification } from '@lf/shared';
import { env } from '../../env.js';

export interface NotifyInput {
  userId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
}

/**
 * Writes an in-app notification, then fans out to the user's devices.
 * The in-app row is the source of truth; push is best-effort.
 */
export async function notifyUser(db: Database, input: NotifyInput): Promise<void> {
  await db.insert(notifications).values({
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    link: input.link ?? null,
  });
  await pushToDevices(db, input);
}

/**
 * FCM delivery is intentionally a stub until the Android app ships.
 * FCM HTTP v1 needs an OAuth2 access token from a service account, which is
 * why it is not wired to FCM_SERVER_KEY alone. See docs/DECISIONS.md.
 */
async function pushToDevices(db: Database, input: NotifyInput): Promise<void> {
  if (!env.fcmKey) return;
  const tokens = await db
    .select({ token: deviceTokens.token })
    .from(deviceTokens)
    .where(eq(deviceTokens.userId, input.userId));
  if (tokens.length === 0) return;
  console.info(`[push] ${tokens.length} device(s) would receive: ${input.title}`);
}

export async function listNotifications(userId: string, limit = 30): Promise<Notification[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function markAllRead(userId: string): Promise<void> {
  const db = getDb();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}

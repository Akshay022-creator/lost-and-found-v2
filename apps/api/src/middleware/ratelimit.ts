import { and, eq, gt, sql } from 'drizzle-orm';
import { loginAttempts } from '@lf/db';
import type { Database } from '@lf/db';
import { fail } from './errors.js';

const WINDOW_MINUTES = 15;
const MAX_FAILURES = 10;

export async function assertLoginAllowed(
  db: Database,
  email: string,
): Promise<void> {
  const since = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000);
  const { rows } = await db.execute<{ count: number }>(sql`
    SELECT count(*)::int AS count FROM login_attempts
    WHERE email = ${email} AND succeeded = false AND created_at > ${since}
  `);
  const count = rows[0]?.count ?? 0;
  if (count >= MAX_FAILURES) {
    throw fail.rateLimited(
      `Too many failed attempts. Try again in ${WINDOW_MINUTES} minutes.`,
    );
  }
}

export async function recordLoginAttempt(
  db: Database,
  email: string,
  ip: string,
  succeeded: boolean,
): Promise<void> {
  await db.insert(loginAttempts).values({ email, ip, succeeded });
}

export async function recentFailures(
  db: Database,
  email: string,
): Promise<number> {
  const since = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000);
  const rows = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.email, email),
        eq(loginAttempts.succeeded, false),
        gt(loginAttempts.createdAt, since),
      ),
    );
  return rows[0]?.value ?? 0;
}

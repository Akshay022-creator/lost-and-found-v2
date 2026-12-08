import { Hono } from 'hono';
import { desc, eq, sql } from 'drizzle-orm';
import { auditLog, claims, getDb, items, users } from '@lf/db';
import type { AdminStats, ItemQuery } from '@lf/shared';
import type { AppEnv } from '../../types.js';
import { requireUser, requireAdmin } from '../../middleware/auth.js';
import { listAllClaims } from '../claims/service.js';
import { listItems } from '../items/repo.js';

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.use('*', requireUser, requireAdmin);

adminRoutes.get('/stats', async (c) => {
  const db = getDb();

  const itemCounts = await db
    .select({ status: items.status, value: sql<number>`count(*)::int` })
    .from(items)
    .groupBy(items.status);

  const claimCounts = await db
    .select({ status: claims.status, value: sql<number>`count(*)::int` })
    .from(claims)
    .groupBy(claims.status);

  const byCategory = await db
    .select({ category: items.category, count: sql<number>`count(*)::int` })
    .from(items)
    .groupBy(items.category)
    .orderBy(desc(sql`count(*)`));

  const byBlock = await db
    .select({ block: items.block, count: sql<number>`count(*)::int` })
    .from(items)
    .groupBy(items.block)
    .orderBy(desc(sql`count(*)`));

  const userCount = await db.select({ value: sql<number>`count(*)::int` }).from(users);

  const median = await db.execute<{ median: string | null }>(sql`
    SELECT percentile_cont(0.5) WITHIN GROUP (
      ORDER BY EXTRACT(EPOCH FROM (c.reviewed_at - i.created_at)) / 86400.0
    )::numeric(10,1) AS median
    FROM claims c
    JOIN items i ON i.id = c.item_id
    WHERE c.status = 'Approved' AND c.reviewed_at IS NOT NULL
  `);

  const pick = (rows: { status: string; value: number }[], key: string) =>
    rows.find((r) => r.status === key)?.value ?? 0;

  const stats: AdminStats = {
    items: {
      total: itemCounts.reduce((sum, r) => sum + r.value, 0),
      open: pick(itemCounts, 'Open'),
      claimPending: pick(itemCounts, 'Claim Pending'),
      returned: pick(itemCounts, 'Returned'),
      withdrawn: pick(itemCounts, 'Withdrawn'),
    },
    claims: {
      pending: pick(claimCounts, 'Pending'),
      approved: pick(claimCounts, 'Approved'),
      rejected: pick(claimCounts, 'Rejected'),
    },
    users: userCount[0]?.value ?? 0,
    byCategory: byCategory.map((r) => ({ category: r.category, count: r.count })),
    byBlock: byBlock.map((r) => ({ block: r.block, count: r.count })),
    medianDaysToReturn: median.rows[0]?.median ? Number(median.rows[0].median) : null,
  };

  return c.json(stats);
});

adminRoutes.get('/items', async (c) => {
  const query = {
    page: Number(c.req.query('page') ?? 1),
    limit: Math.min(Number(c.req.query('limit') ?? 50), 50),
    sort: 'newest',
  } as ItemQuery;
  return c.json(await listItems(query));
});

adminRoutes.get('/claims', async (c) => c.json({ claims: await listAllClaims() }));

adminRoutes.get('/users', async (c) => {
  const db = getDb();
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      dept: users.dept,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(200);
  return c.json({ users: rows });
});

adminRoutes.get('/audit', async (c) => {
  const db = getDb();
  const rows = await db
    .select()
    .from(auditLog)
    .orderBy(desc(auditLog.createdAt))
    .limit(100);
  return c.json({ entries: rows });
});

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Guard against spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

adminRoutes.get('/export.csv', async (c) => {
  const db = getDb();
  const rows = await db.select().from(items).orderBy(desc(items.createdAt)).limit(5000);

  const header = [
    'id', 'type', 'status', 'category', 'title', 'block', 'location',
    'occurred_on', 'contact_email', 'contact_phone', 'is_urgent', 'created_at',
  ];

  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [
        r.id, r.type, r.status, r.category, r.title, r.block, r.location,
        r.occurredOn, r.contactEmail, r.contactPhone ?? '', r.isUrgent ? 'YES' : 'NO',
        r.createdAt.toISOString(),
      ].map(csvCell).join(','),
    ),
  ];

  const filename = `lost-and-found-${new Date().toISOString().slice(0, 10)}.csv`;
  return c.body(lines.join('\n'), 200, {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': `attachment; filename="${filename}"`,
  });
});

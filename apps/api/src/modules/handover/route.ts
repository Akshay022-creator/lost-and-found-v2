import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import { claims, getDb, items, users } from '@lf/db';
import type { Handover } from '@lf/shared';
import type { AppEnv } from '../../types.js';
import { requireUser } from '../../middleware/auth.js';
import { fail } from '../../middleware/errors.js';
import { getItemById } from '../items/repo.js';

export const handoverRoutes = new Hono<AppEnv>();

handoverRoutes.get('/:itemId', requireUser, async (c) => {
  const user = c.get('user');
  const itemId = c.req.param('itemId');
  const db = getDb();

  const item = await getItemById(itemId);
  if (!item) throw fail.notFound('That item no longer exists');
  if (item.status !== 'Returned') {
    throw fail.conflict('This item has not been handed over yet');
  }

  const [approved] = await db
    .select({ claim: claims, claimantName: users.name, claimantEmail: users.email })
    .from(claims)
    .leftJoin(users, eq(claims.userId, users.id))
    .where(and(eq(claims.itemId, itemId), eq(claims.status, 'Approved')));

  if (!approved) throw fail.notFound('No approved claim exists for this item');

  const isClaimant = approved.claim.userId === user.id;
  const isOwner = item.reportedBy === user.id;
  if (!isClaimant && !isOwner && user.role !== 'admin') throw fail.forbidden();

  const payload: Handover = {
    slipNumber: `LF-${approved.claim.id.slice(0, 8).toUpperCase()}`,
    handoverCode: approved.claim.handoverCode ?? '—',
    item,
    claimant: {
      id: approved.claim.userId,
      name: approved.claimantName ?? 'Unknown',
      email: approved.claimantEmail ?? '',
    },
    approvedBy: approved.claim.reviewedBy ? { id: approved.claim.reviewedBy, name: 'Verified by reporter or admin' } : null,
    approvedAt: approved.claim.reviewedAt ? approved.claim.reviewedAt.toISOString() : null,
  };

  return c.json(payload);
});

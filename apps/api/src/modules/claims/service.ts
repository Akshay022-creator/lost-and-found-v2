import { and, desc, eq, ne } from 'drizzle-orm';
import { claims, getDb, items, users, withTransaction } from '@lf/db';
import type { Claim, ClaimInput } from '@lf/shared';
import type { SessionUser } from '../../lib/jwt.js';
import { writeAudit } from '../../lib/audit.js';
import { toClaim } from '../../lib/mappers.js';
import { fail } from '../../middleware/errors.js';
import { notifyUser } from '../notifications/service.js';
import { generateHandoverCode } from '../../lib/codes.js';

const claimSelect = { claim: claims, userName: users.name, itemTitle: items.title };

function map(row: { claim: typeof claims.$inferSelect; userName: string | null; itemTitle: string | null }): Claim {
  return { ...toClaim(row.claim, row.itemTitle ?? undefined), userName: row.userName ?? 'Unknown' };
}

function asConflict(err: unknown, message: string): never {
  const code = (err as { code?: string }).code;
  if (code === '23505') throw fail.conflict(message);
  throw err;
}

export async function submitClaim(user: SessionUser, input: ClaimInput): Promise<Claim> {
  try {
    return await withTransaction(async (tx) => {
      const [item] = await tx.select().from(items).where(eq(items.id, input.itemId)).for('update');
      if (!item) throw fail.notFound('That item no longer exists');
      if (item.type !== 'Found') {
        throw fail.validation({ itemId: ['Claims can only be submitted on Found items'] });
      }
      if (item.status === 'Returned' || item.status === 'Withdrawn') {
        throw fail.conflict('This item is no longer available to claim');
      }
      if (item.reportedBy === user.id) {
        throw fail.validation({ itemId: ['You cannot claim an item you reported yourself'] });
      }

      const [row] = await tx
        .insert(claims)
        .values({
          itemId: input.itemId,
          userId: user.id,
          proof: input.proof,
          contactPhone: input.contactPhone ?? null,
        })
        .returning();
      if (!row) throw new Error('Claim insert returned no row');

      await tx
        .update(items)
        .set({ status: 'Claim Pending', updatedAt: new Date() })
        .where(eq(items.id, input.itemId));

      await notifyUser(tx, {
        userId: item.reportedBy,
        type: 'claim.received',
        title: 'New claim on your item',
        body: `${user.name} submitted proof for "${item.title}". Review it to accept or reject.`,
        link: `/item/${item.id}`,
      });

      await writeAudit(tx, {
        actorId: user.id,
        action: 'claim.created',
        entityType: 'claim',
        entityId: row.id,
        detail: { itemId: item.id },
      });

      return toClaim(row, item.title);
    });
  } catch (err) {
    asConflict(err, 'You already have a claim on this item');
  }
}

export async function approveClaim(user: SessionUser, claimId: string): Promise<{ itemId: string }> {
  try {
    return await withTransaction(async (tx) => {
      const [claim] = await tx.select().from(claims).where(eq(claims.id, claimId));
      if (!claim) throw fail.notFound('That claim no longer exists');

      const [item] = await tx.select().from(items).where(eq(items.id, claim.itemId)).for('update');
      if (!item) throw fail.notFound('That item no longer exists');
      if (item.reportedBy !== user.id && user.role !== 'admin') throw fail.forbidden();
      if (claim.status !== 'Pending') {
        throw fail.conflict(`This claim was already ${claim.status.toLowerCase()}`);
      }

      await tx
        .update(claims)
        .set({
          status: 'Approved',
          reviewedBy: user.id,
          reviewedAt: new Date(),
          handoverCode: claim.handoverCode ?? generateHandoverCode(),
        })
        .where(eq(claims.id, claimId));

      await tx
        .update(claims)
        .set({ status: 'Rejected', reviewedBy: user.id, reviewedAt: new Date() })
        .where(and(eq(claims.itemId, claim.itemId), ne(claims.id, claimId), eq(claims.status, 'Pending')));

      await tx
        .update(items)
        .set({ status: 'Returned', updatedAt: new Date() })
        .where(eq(items.id, claim.itemId));

      await notifyUser(tx, {
        userId: claim.userId,
        type: 'claim.approved',
        title: 'Your claim was approved',
        body: `"${item.title}" is yours. Open the item to see your handover slip.`,
        link: `/item/${item.id}`,
      });

      await writeAudit(tx, {
        actorId: user.id,
        action: 'claim.approved',
        entityType: 'claim',
        entityId: claimId,
        detail: { itemId: claim.itemId },
      });

      return { itemId: claim.itemId };
    });
  } catch (err) {
    asConflict(err, 'Another claim on this item was already approved');
  }
}

export async function rejectClaim(user: SessionUser, claimId: string): Promise<{ itemId: string }> {
  return withTransaction(async (tx) => {
    const [claim] = await tx.select().from(claims).where(eq(claims.id, claimId));
    if (!claim) throw fail.notFound('That claim no longer exists');

    const [item] = await tx.select().from(items).where(eq(items.id, claim.itemId)).for('update');
    if (!item) throw fail.notFound('That item no longer exists');
    if (item.reportedBy !== user.id && user.role !== 'admin') throw fail.forbidden();
    if (claim.status !== 'Pending') {
      throw fail.conflict(`This claim was already ${claim.status.toLowerCase()}`);
    }

    await tx
      .update(claims)
      .set({ status: 'Rejected', reviewedBy: user.id, reviewedAt: new Date() })
      .where(eq(claims.id, claimId));

    const stillPending = await tx
      .select({ id: claims.id })
      .from(claims)
      .where(and(eq(claims.itemId, claim.itemId), eq(claims.status, 'Pending')));

    if (stillPending.length === 0 && item.status === 'Claim Pending') {
      await tx.update(items).set({ status: 'Open', updatedAt: new Date() }).where(eq(items.id, claim.itemId));
    }

    await notifyUser(tx, {
      userId: claim.userId,
      type: 'claim.rejected',
      title: 'Your claim was not accepted',
      body: `The finder could not verify your proof for "${item.title}".`,
      link: `/item/${item.id}`,
    });

    await writeAudit(tx, {
      actorId: user.id,
      action: 'claim.rejected',
      entityType: 'claim',
      entityId: claimId,
      detail: { itemId: claim.itemId },
    });

    return { itemId: claim.itemId };
  });
}

export async function listMyClaims(userId: string): Promise<Claim[]> {
  const db = getDb();
  const rows = await db
    .select(claimSelect)
    .from(claims)
    .leftJoin(users, eq(claims.userId, users.id))
    .leftJoin(items, eq(claims.itemId, items.id))
    .where(eq(claims.userId, userId))
    .orderBy(desc(claims.createdAt));
  return rows.map(map);
}

export async function listIncomingClaims(userId: string): Promise<Claim[]> {
  const db = getDb();
  const rows = await db
    .select(claimSelect)
    .from(claims)
    .leftJoin(users, eq(claims.userId, users.id))
    .leftJoin(items, eq(claims.itemId, items.id))
    .where(eq(items.reportedBy, userId))
    .orderBy(desc(claims.createdAt));
  return rows.map(map);
}

export async function listAllClaims(): Promise<Claim[]> {
  const db = getDb();
  const rows = await db
    .select(claimSelect)
    .from(claims)
    .leftJoin(users, eq(claims.userId, users.id))
    .leftJoin(items, eq(claims.itemId, items.id))
    .orderBy(desc(claims.createdAt))
    .limit(200);
  return rows.map(map);
}

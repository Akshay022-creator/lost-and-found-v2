import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { claims, getDb, items } from '@lf/db';
import type { VerifyResult } from '@lf/shared';
import type { AppEnv } from '../../types.js';

export const verifyRoutes = new Hono<AppEnv>();

/**
 * Public. Confirms a printed handover slip is genuine.
 * Deliberately returns no names, emails or phone numbers.
 */
verifyRoutes.get('/:code', async (c) => {
  const code = c.req.param('code').trim().toUpperCase();
  if (code.length < 6 || code.length > 12) {
    return c.json({ valid: false } satisfies VerifyResult);
  }

  const db = getDb();
  const [row] = await db
    .select({ claim: claims, item: items })
    .from(claims)
    .innerJoin(items, eq(claims.itemId, items.id))
    .where(eq(claims.handoverCode, code));

  if (!row) return c.json({ valid: false } satisfies VerifyResult);

  const result: VerifyResult = {
    valid: true,
    code,
    itemTitle: row.item.title,
    block: row.item.block,
    handedOverAt: row.claim.reviewedAt ? row.claim.reviewedAt.toISOString() : undefined,
    slipNumber: `LF-${row.claim.id.slice(0, 8).toUpperCase()}`,
  };
  return c.json(result);
});

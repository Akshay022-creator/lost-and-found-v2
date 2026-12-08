import { Hono } from 'hono';
import QRCode from 'qrcode';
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

/** SVG QR pointing at the public verification page for this code. */
verifyRoutes.get('/:code/qr', async (c) => {
  const code = c.req.param('code').trim().toUpperCase();
  if (code.length < 6 || code.length > 12) return c.text('Invalid code', 400);

  const origin = new URL(c.req.url).origin;
  const svg = await QRCode.toString(`${origin}/?verify=${code}`, {
    type: 'svg',
    margin: 1,
    width: 180,
  });

  return c.body(svg, 200, {
    'content-type': 'image/svg+xml',
    'cache-control': 'public, max-age=86400',
  });
});

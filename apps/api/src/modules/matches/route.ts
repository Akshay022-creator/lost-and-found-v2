import { Hono } from 'hono';
import { z } from 'zod';
import { BLOCKS, CATEGORIES, ITEM_TYPES, isoDateSchema } from '@lf/shared';
import type { AppEnv } from '../../types.js';
import { parse } from '../../middleware/errors.js';
import { matchesForDraft } from '../items/service.js';

export const matchRoutes = new Hono<AppEnv>();

const draftSchema = z.object({
  type: z.enum(ITEM_TYPES),
  category: z.enum(CATEGORIES),
  block: z.enum(BLOCKS),
  title: z.string().trim().min(3).max(120),
  occurredOn: isoDateSchema,
});

/** Pre-post check: "are you sure this has not already been reported?" */
matchRoutes.post('/', async (c) => {
  const input = parse(draftSchema, await c.req.json());
  return c.json({ matches: await matchesForDraft(input) });
});

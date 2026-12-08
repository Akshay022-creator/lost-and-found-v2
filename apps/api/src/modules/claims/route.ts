import { Hono } from 'hono';
import { claimInputSchema } from '@lf/shared';
import type { AppEnv } from '../../types.js';
import { parse } from '../../middleware/errors.js';
import { requireUser } from '../../middleware/auth.js';
import {
  approveClaim, listIncomingClaims, listMyClaims, rejectClaim, submitClaim,
} from './service.js';

export const claimRoutes = new Hono<AppEnv>();

claimRoutes.post('/', requireUser, async (c) => {
  const input = parse(claimInputSchema, await c.req.json());
  return c.json(await submitClaim(c.get('user'), input), 201);
});

claimRoutes.get('/mine', requireUser, async (c) => {
  return c.json({ claims: await listMyClaims(c.get('user').id) });
});

claimRoutes.get('/incoming', requireUser, async (c) => {
  return c.json({ claims: await listIncomingClaims(c.get('user').id) });
});

claimRoutes.post('/:id/approve', requireUser, async (c) => {
  return c.json(await approveClaim(c.get('user'), c.req.param('id')));
});

claimRoutes.post('/:id/reject', requireUser, async (c) => {
  return c.json(await rejectClaim(c.get('user'), c.req.param('id')));
});

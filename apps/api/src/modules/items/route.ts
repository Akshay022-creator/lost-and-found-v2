import { Hono } from 'hono';
import { itemInputSchema, itemQuerySchema, statusUpdateSchema } from '@lf/shared';
import type { AppEnv } from '../../types.js';
import { parse } from '../../middleware/errors.js';
import { requireUser } from '../../middleware/auth.js';
import { browseItems, changeStatus, readItem, removeItem, reportItem } from './service.js';

export const itemRoutes = new Hono<AppEnv>();

itemRoutes.get('/', async (c) => {
  const query = parse(itemQuerySchema, c.req.query());
  return c.json(await browseItems(query));
});

itemRoutes.get('/:id', async (c) => c.json(await readItem(c.req.param('id'))));

itemRoutes.post('/', requireUser, async (c) => {
  const input = parse(itemInputSchema, await c.req.json());
  const item = await reportItem(c.get('user'), input);
  return c.json(item, 201);
});

itemRoutes.patch('/:id/status', requireUser, async (c) => {
  const { status } = parse(statusUpdateSchema, await c.req.json());
  return c.json(await changeStatus(c.get('user'), c.req.param('id'), status));
});

itemRoutes.delete('/:id', requireUser, async (c) => {
  await removeItem(c.get('user'), c.req.param('id'));
  return c.json({ ok: true });
});

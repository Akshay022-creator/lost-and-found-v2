import { Hono } from 'hono';
import type { AppEnv } from '../../types.js';
import { fail } from '../../middleware/errors.js';
import { getImage, isStorageKey } from '../uploads/storage.js';

export const imageRoutes = new Hono<AppEnv>();

/** Public read-through for uploaded photos. Keys are unguessable UUIDs. */
imageRoutes.get('/:key', async (c) => {
  const key = c.req.param('key');
  if (!isStorageKey(key)) throw fail.notFound('No such image');

  try {
    const image = await getImage(key);
    if (!image) throw fail.notFound('No such image');

    return c.body(image.data, 200, {
      'content-type': image.contentType,
      'cache-control': 'public, max-age=31536000, immutable',
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'HttpError') throw err;
    console.error('[images] read failed:', err);
    throw fail.notFound('No such image');
  }
});

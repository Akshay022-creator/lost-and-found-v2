import { Hono } from 'hono';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AppEnv } from '../../types.js';
import { parse, fail } from '../../middleware/errors.js';
import { requireUser } from '../../middleware/auth.js';
import { putImage } from './storage.js';

export const uploadRoutes = new Hono<AppEnv>();

const MAX_BYTES = 2 * 1024 * 1024;

const uploadSchema = z.object({
  dataUrl: z.string().min(32).max(4 * 1024 * 1024),
});

const DATA_URL = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

/**
 * Accepts a compressed data URL and stores it. The browser shrinks the image
 * before sending, so this stays well inside the function payload limit.
 */
uploadRoutes.post('/', requireUser, async (c) => {
  const { dataUrl } = parse(uploadSchema, await c.req.json());

  const match = DATA_URL.exec(dataUrl);
  if (!match) throw fail.validation({ dataUrl: ['Expected a png, jpeg or webp data URL'] });

  const [, subtype = 'webp', base64 = ''] = match;
  const buffer = Buffer.from(base64, 'base64');

  if (buffer.byteLength === 0) throw fail.validation({ dataUrl: ['Image is empty'] });
  if (buffer.byteLength > MAX_BYTES) {
    throw fail.validation({ dataUrl: ['Image must be under 2 MB after compression'] });
  }

  const extension = subtype === 'jpeg' ? 'jpg' : subtype;
  const key = `${randomUUID()}.${extension}`;

  try {
    await putImage(key, buffer, `image/${subtype}`);
  } catch (err) {
    console.error('[uploads] storage unavailable:', err);
    throw fail.unavailable('Photo storage is not available right now.');
  }

  const origin = new URL(c.req.url).origin;
  return c.json({ url: `${origin}/api/images/${key}`, key }, 201);
});

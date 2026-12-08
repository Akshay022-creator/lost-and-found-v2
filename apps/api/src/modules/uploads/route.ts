import { Hono } from 'hono';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import type { AppEnv } from '../../types.js';
import { env } from '../../env.js';
import { fail } from '../../middleware/errors.js';
import { requireUser } from '../../middleware/auth.js';

export const uploadRoutes = new Hono<AppEnv>();

/**
 * Issues a short-lived token so the browser or app uploads the image straight
 * to Blob storage. Image bytes never pass through the API, and never touch Postgres.
 */
uploadRoutes.post('/token', requireUser, async (c) => {
  if (!env.blobToken) {
    throw fail.unavailable(
      'Photo uploads are not configured. Set BLOB_READ_WRITE_TOKEN to enable them.',
    );
  }

  const body = (await c.req.json()) as HandleUploadBody;
  const result = await handleUpload({
    body,
    request: c.req.raw,
    onBeforeGenerateToken: async () => ({
      allowedContentTypes: ['image/jpeg', 'image/png', 'image/webp'],
      maximumSizeInBytes: 5 * 1024 * 1024,
      addRandomSuffix: true,
    }),
    onUploadCompleted: async ({ blob }) => {
      console.info('[blob] upload completed', blob.url);
    },
  });

  return c.json(result);
});

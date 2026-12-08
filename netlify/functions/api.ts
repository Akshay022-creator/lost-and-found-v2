/**
 * Netlify Function entry point.
 *
 * `config.path` routes every /api/* request here while preserving the original
 * path, so the Hono app sees the same URLs it sees on Vercel and in local dev.
 */
import { app } from '../../apps/api/src/app';

export const config = { path: '/api/*' };

export default async function handler(req: Request): Promise<Response> {
  return app.fetch(req);
}

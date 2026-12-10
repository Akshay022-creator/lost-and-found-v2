/**
 * Local server: the API and the built web client on one port.
 *
 *   npm run local      -> http://localhost:3000
 *
 * On Netlify the same Hono app runs as a function instead (see
 * netlify/functions/api.ts); this file is only for local use.
 */
import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));

// Load .env from the repo root first, then apps/api/.env if present.
config({ path: resolve(here, '../../../.env') });
config({ path: resolve(here, '../.env') });

if (!process.env.JWT_SECRET) {
  console.error('\n  JWT_SECRET is missing. Copy .env.example to .env and fill it in.\n');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('\n  DATABASE_URL is missing. Copy .env.example to .env and fill it in.\n');
  process.exit(1);
}

const { app } = await import('./app.js');
const { serve } = await import('@hono/node-server');
const { serveStatic } = await import('@hono/node-server/serve-static');

const distDir = resolve(here, '../../web/dist');

if (existsSync(distDir)) {
  app.use('/*', serveStatic({ root: distDir }));
  console.log('  serving the web client from apps/web/dist');
} else {
  console.log('  apps/web/dist not found — API only. Run `npm run build -w @lf/web` first.');
}

const port = Number(process.env.PORT ?? 3000);
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`\n  Campus Lost & Found  →  http://localhost:${info.port}\n`);
});

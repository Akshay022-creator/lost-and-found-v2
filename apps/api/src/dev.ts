import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { serve } from '@hono/node-server';

const here = dirname(fileURLToPath(import.meta.url));
config({ path: [resolve(here, '../../../.env'), resolve(here, '../.env')] });

// Imported after dotenv so assertBootEnv sees the variables.
const { app } = await import('./app.js');

const port = Number(process.env.PORT ?? 3000);
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});

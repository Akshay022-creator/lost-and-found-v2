import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

const { Pool } = pg;

let pool: pg.Pool | null = null;

function needsSsl(connectionString: string): boolean {
  return /sslmode=require|neon\.tech|supabase\.co|render\.com/.test(connectionString);
}

export function getPool(): pg.Pool {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  }
  pool = new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX ?? 3),
    ssl: needsSsl(connectionString) ? { rejectUnauthorized: false } : undefined,
  });
  return pool;
}

/** The one type every consumer should use for a db handle. */
export type Database = NodePgDatabase<typeof schema>;

export function getDb(): Database {
  return drizzle(getPool(), { schema });
}

/** Runs fn inside a real transaction. Use for anything that touches two tables. */
export async function withTransaction<T>(
  fn: (tx: Database) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const tx = drizzle(client, { schema });
    const result = await fn(tx);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export { schema };

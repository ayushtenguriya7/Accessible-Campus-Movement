import { Pool } from 'pg';

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'Missing DATABASE_URL environment variable. Set DATABASE_URL in .env.local to connect to PostgreSQL.'
    );
  }

  return new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
}

// Reuse a single PostgreSQL pool across requests and Next.js hot reloads
export function getPool() {
  if (!globalThis.__pgPool) {
    globalThis.__pgPool = createPool();
  }
  return globalThis.__pgPool;
}

export async function query(sqlText, sqlParams) {
  return getPool().query(sqlText, sqlParams);
}

export default getPool;

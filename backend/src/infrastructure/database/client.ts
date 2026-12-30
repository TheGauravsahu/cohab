import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import { backendEnv } from '../../config/env.js';
import { AppError } from '../../shared/types/errors.js';
import * as schema from './schema.js';

export type Database = NeonDatabase<typeof schema>;

let cachedPool: Pool | null = null;
let cachedDb: Database | null = null;

export function getDb(): Database | null {
  if (!backendEnv.databaseUrl) {
    return null;
  }

  if (!cachedDb) {
    // Uses standard WebSocket when available (Node 22+ includes global WebSocket).
    if (typeof WebSocket !== 'undefined') {
      neonConfig.webSocketConstructor = WebSocket;
    }
    cachedPool = new Pool({ connectionString: backendEnv.databaseUrl });
    cachedDb = drizzle(cachedPool, { schema });
  }

  return cachedDb;
}

export function requireDb(): Database {
  const db = getDb();
  if (!db) {
    throw new AppError({
      code: 'EXTERNAL_PROVIDER_ERROR',
      message: 'Database is not configured. Set DATABASE_URL to your Neon PostgreSQL connection string.',
      httpStatus: 503,
    });
  }
  return db;
}

export async function checkDatabaseHealth(): Promise<'connected' | 'not_configured' | 'error'> {
  if (!backendEnv.databaseUrl || !cachedPool && !getDb()) {
    return 'not_configured';
  }
  try {
    await cachedPool!.query('SELECT 1');
    return 'connected';
  } catch {
    return 'error';
  }
}

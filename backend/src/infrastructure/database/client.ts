import { lookup, Resolver } from 'node:dns/promises';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { backendEnv } from '../../config/env.js';
import { AppError } from '../../shared/types/errors.js';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;

let cachedPool: Pool | null = null;
let cachedDb: Database | null = null;

async function resolvePoolConfig(connectionString: string) {
  const url = new URL(connectionString);
  const hostname = url.hostname;
  const port = url.port ? Number(url.port) : 5432;
  const database = url.pathname.replace(/^\//, '') || 'neondb';
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);

  let hostToUse = hostname;
  try {
    await lookup(hostname);
  } catch {
    // Some local ISP/router DNS resolvers refuse .neon.tech lookups; fall back to public DNS
    // while keeping full TLS verify-full SNI validation against the original hostname.
    const resolver = new Resolver();
    resolver.setServers(['8.8.8.8', '1.1.1.1']);
    const addresses = await resolver.resolve4(hostname);
    if (addresses[0]) {
      hostToUse = addresses[0];
    }
  }

  return {
    host: hostToUse,
    port,
    user,
    password,
    database,
    ssl: {
      rejectUnauthorized: true,
      servername: hostname,
    },
    enableChannelBinding: url.searchParams.get('channel_binding') === 'require',
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  };
}

export async function initDatabase(): Promise<Database | null> {
  if (!backendEnv.databaseUrl) {
    return null;
  }

  if (!cachedDb) {
    const config = await resolvePoolConfig(backendEnv.databaseUrl);
    cachedPool = new Pool(config);
    cachedDb = drizzle(cachedPool, { schema });
  }

  return cachedDb;
}

export function getDb(): Database | null {
  if (!backendEnv.databaseUrl) {
    return null;
  }

  if (!cachedDb) {
    cachedPool = new Pool({
      connectionString: backendEnv.databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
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

export async function closeDatabase(): Promise<void> {
  if (cachedPool) {
    await cachedPool.end();
    cachedPool = null;
    cachedDb = null;
  }
}

export async function checkDatabaseHealth(): Promise<'connected' | 'not_configured' | 'error'> {
  if (!backendEnv.databaseUrl) {
    return 'not_configured';
  }
  try {
    await initDatabase();
    if (!cachedPool) {
      return 'not_configured';
    }
    await cachedPool.query('SELECT 1');
    return 'connected';
  } catch (err) {
    if (backendEnv.nodeEnv !== 'test') {
      console.error('[cohab-backend] Database health check failed:', err);
    }
    return 'error';
  }
}

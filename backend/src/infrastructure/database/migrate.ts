import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { initDatabase } from './client.js';

async function main() {
  const db = await initDatabase();
  if (!db) {
    console.error('[cohab-migrate] DATABASE_URL is not configured.');
    process.exit(1);
  }

  console.log('[cohab-migrate] Applying Drizzle migrations to Neon PostgreSQL...');
  await migrate(db, { migrationsFolder: './drizzle' });
  console.log('[cohab-migrate] Migrations applied successfully.');
  process.exit(0);
}

main().catch((err) => {
  console.error('[cohab-migrate] Migration failed:', err);
  process.exit(1);
});

import { closeDatabase, initDatabase } from '../../infrastructure/database/client.js';
import { AppError } from '../../shared/types/errors.js';
import { bootstrapFirstSuperAdmin } from './services/admin-auth-service.js';

async function main(): Promise<void> {
  const username = process.env.SUPER_ADMIN_BOOTSTRAP_USERNAME?.trim();
  const password = process.env.SUPER_ADMIN_BOOTSTRAP_PASSWORD;
  if (!username || username.length < 2 || !password || password.length < 12) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Set a Super Admin username and password of at least 12 characters for this one-time command.',
      httpStatus: 400,
    });
  }

  await initDatabase();
  await bootstrapFirstSuperAdmin({ username, password });
  console.info(`Created the initial Super Admin account "${username}". Remove the bootstrap environment values.`);
}

void main()
  .catch((error: unknown) => {
    if (error instanceof AppError) {
      console.error(`[super-admin-bootstrap] ${error.message}`);
    } else {
      console.error('[super-admin-bootstrap] Bootstrap failed. Check secure backend logs for details.');
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });

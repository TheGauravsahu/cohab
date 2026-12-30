import { serve } from '@hono/node-server';
import { backendEnv } from './config/env.js';
import { checkDatabaseHealth } from './infrastructure/database/client.js';
import { createApiApp } from './routes/api.js';

const app = createApiApp();

serve(
  {
    fetch: app.fetch,
    port: backendEnv.port,
  },
  async (info) => {
    const dbStatus = await checkDatabaseHealth();
    console.log(
      `[cohab-backend] listening on http://localhost:${info.port} (db: ${dbStatus}, cors: ${backendEnv.frontendOrigin})`,
    );
  },
);

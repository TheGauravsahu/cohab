import { z } from 'zod';

const BackendEnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  FRONTEND_ORIGIN: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().optional(),
  IMAGEKIT_PUBLIC_KEY: z.string().optional(),
  IMAGEKIT_PRIVATE_KEY: z.string().optional(),
  IMAGEKIT_URL_ENDPOINT: z.string().optional(),
});

const parsed = BackendEnvSchema.parse(process.env);

export const backendEnv = {
  port: parsed.PORT,
  nodeEnv: parsed.NODE_ENV,
  isProduction: parsed.NODE_ENV === 'production',
  frontendOrigin: parsed.FRONTEND_ORIGIN,
  databaseUrl: parsed.DATABASE_URL && parsed.DATABASE_URL.trim().length > 0
    ? parsed.DATABASE_URL.trim()
    : undefined,
  imagekit: {
    publicKey: parsed.IMAGEKIT_PUBLIC_KEY,
    privateKey: parsed.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: parsed.IMAGEKIT_URL_ENDPOINT,
  },
} as const;

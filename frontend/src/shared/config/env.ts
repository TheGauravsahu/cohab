import { z } from 'zod';

const EnvSchema = z.object({
  VITE_API_BASE_URL: z.string().url().optional(),
});

const parsed = EnvSchema.safeParse(import.meta.env);

export const env = {
  apiBaseUrl: parsed.success ? parsed.data.VITE_API_BASE_URL : undefined,
};

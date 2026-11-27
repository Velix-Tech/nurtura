import { z } from 'zod';

// Typed, validated configuration: the process refuses to start on bad config (blueprint doc 09 §4).
const Env = z.object({
  DATABASE_URL: z.string().url(),
  PORT: z.coerce.number().int().default(3000),
  WEB_ORIGINS: z.string().transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),
  PUBLIC_WEB_URL: z.string().url(),
  COOKIE_SECURE: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  PLATFORM_ADMIN_KEY: z.string().min(24, 'PLATFORM_ADMIN_KEY must be at least 24 characters'),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(12),
});

export type Config = z.infer<typeof Env>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = Env.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid configuration: ${issues}`);
  }
  return parsed.data;
}

export const CONFIG = Symbol('CONFIG');

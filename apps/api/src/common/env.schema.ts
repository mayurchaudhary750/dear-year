import { z } from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    APP_VERSION: z.string().default('0.1.0'),
    TRUST_PROXY: z.string().default('false'),
    WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    DATABASE_DIRECT_URL: z.string().optional(),
    AUTH_SESSION_SECRET: z.string().min(32, 'AUTH_SESSION_SECRET must be at least 32 characters'),
    COOKIE_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    COOKIE_DOMAIN: z.string().optional(),
    ARGON2_MEMORY_KB: z.coerce.number().int().min(4096).max(262144).default(65536),
    ENABLE_SWAGGER: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
    DEFAULT_LAUNCH_YEAR: z.coerce.number().int().min(2000).max(2100).default(2027),
    MIN_TRACKING_YEAR: z.coerce.number().int().default(2000),
    MAX_TRACKING_YEAR: z.coerce.number().int().default(2100),
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    STORAGE_LOCAL_DIR: z.string().default('./storage'),
    S3_ENDPOINT: z.string().url().optional(),
    S3_REGION: z.string().default('auto'),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    MEDIA_MAX_BYTES: z.coerce.number().int().min(1024).max(10_485_760).default(10_485_760),
    MEDIA_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(600),
    API_BASE_URL: z.string().url().default('http://localhost:4000'),
    PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
    REDIS_URL: z.string().url().optional(),
    SENTRY_DSN: z.string().url().optional(),
    EMAIL_DRIVER: z.enum(['console', 'resend', 'smtp']).default('console'),
    EMAIL_FROM: z.string().default('DearYear <noreply@example.com>'),
    RESEND_API_KEY: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    METRICS_TOKEN: z.string().min(16).optional(),
    SLOW_REQUEST_THRESHOLD_MS: z.coerce.number().int().min(100).max(60_000).default(2000),
    ALLOW_SIGNUPS: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    ENABLE_EXPORTS: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    ENABLE_PUBLIC_SHARES: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    ENABLE_EXTERNAL_QUOTES: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_DRIVER === 'resend' && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['RESEND_API_KEY'],
        message: 'RESEND_API_KEY is required when EMAIL_DRIVER=resend.',
      });
    }
    if (env.EMAIL_DRIVER === 'smtp' && !env.SMTP_HOST) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_HOST'],
        message: 'SMTP_HOST is required when EMAIL_DRIVER=smtp.',
      });
    }
    if (env.STORAGE_DRIVER === 's3') {
      for (const field of ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const) {
        if (!env[field]) {
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: `${field} is required when STORAGE_DRIVER=s3.`,
          });
        }
      }
    }
    if (env.NODE_ENV === 'production') {
      if (!env.COOKIE_SECURE) {
        ctx.addIssue({
          code: 'custom',
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE must be true in production.',
        });
      }
      if (/replace-with|change-me|changeme|example/i.test(env.AUTH_SESSION_SECRET)) {
        ctx.addIssue({
          code: 'custom',
          path: ['AUTH_SESSION_SECRET'],
          message: 'AUTH_SESSION_SECRET must not use a placeholder value in production.',
        });
      }
      for (const field of ['WEB_ORIGIN', 'API_BASE_URL', 'PUBLIC_APP_URL'] as const) {
        if (!env[field].startsWith('https://')) {
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: `${field} must use https:// in production.`,
          });
        }
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function loadAndValidateEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  cachedEnv = {
    ...parsed.data,
    WEB_ORIGIN: new URL(parsed.data.WEB_ORIGIN).origin,
    API_BASE_URL: parsed.data.API_BASE_URL.replace(/\/+$/, ''),
    PUBLIC_APP_URL: parsed.data.PUBLIC_APP_URL.replace(/\/+$/, ''),
  };
  return cachedEnv;
}

export function getEnv(): AppEnv {
  return cachedEnv ?? loadAndValidateEnv();
}

import { z } from 'zod';

/**
 * Environment contract. Every secret/config value comes from process.env and is
 * validated here once at boot — the rest of the app imports the typed `env`.
 * (TTLs are in SECONDS to keep jsonwebtoken's typing simple.)
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z
    .string()
    .min(1)
    .refine((v) => v.startsWith('mongodb://') || v.startsWith('mongodb+srv://'), {
      message: 'MONGODB_URI must start with mongodb:// or mongodb+srv://',
    }),
  CORS_ORIGIN: z.string().url().default('http://localhost:3000'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  JWT_ACCESS_TTL: z.coerce.number().int().positive().default(900), // 15m
  JWT_REFRESH_TTL: z.coerce.number().int().positive().default(2_592_000), // 30d

  // OTP
  OTP_TTL: z.coerce.number().int().positive().default(300), // 5m
  OTP_LENGTH: z.coerce.number().int().min(4).max(8).default(6),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_RESEND_COOLDOWN: z.coerce.number().int().nonnegative().default(60), // seconds

  // SMS + OAuth
  SMS_PROVIDER: z.enum(['console', 'msg91', 'twilio']).default('console'),
  GOOGLE_CLIENT_ID: z.string().optional(),

  // Cloudinary (media). All three required to enable image upload.
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  // Seed
  SEED_ADMIN_MOBILE: z.string().default('+919999900000'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Fail fast and loud — never boot with a broken config.
  console.error(
    '❌ Invalid environment variables:\n',
    JSON.stringify(parsed.error.flatten().fieldErrors, null, 2),
  );
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;

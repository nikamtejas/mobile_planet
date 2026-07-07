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
  // Comma-separated list of allowed browser origins. Defaults cover the common
  // local dev origins so a Next port/host drift (3000↔3001, localhost↔127.0.0.1)
  // doesn't silently break fetches with a CORS error.
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  JWT_ACCESS_TTL: z.coerce.number().int().positive().default(259_200), // 3d
  JWT_REFRESH_TTL: z.coerce.number().int().positive().default(2_592_000), // 30d

  // OTP
  OTP_TTL: z.coerce.number().int().positive().default(300), // 5m
  OTP_LENGTH: z.coerce.number().int().min(4).max(8).default(6),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_RESEND_COOLDOWN: z.coerce.number().int().nonnegative().default(60), // seconds

  // SMS + OAuth
  SMS_PROVIDER: z.enum(['console', 'msg91', 'twilio']).default('console'),
  GOOGLE_CLIENT_ID: z.string().optional(),

  // Twilio (testing). FROM may be a phone number (+E.164) or a Messaging Service SID (MG…).
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM: z.string().optional(),

  // MSG91 (India / production). Flow API v5 with a DLT-approved template.
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_SENDER_ID: z.string().optional(),
  MSG91_OTP_TEMPLATE_ID: z.string().optional(),
  MSG91_OTP_VAR: z.string().default('OTP'), // template variable name for the code
  MSG91_FLOW_TEMPLATE_ID: z.string().optional(), // generic message template

  // Email (verification codes). 'console' logs to the server; 'smtp' sends via a
  // real SMTP server (e.g. Gmail with an app password); 'resend' is a placeholder.
  // Dev surfaces the code in the response only for 'console'.
  EMAIL_PROVIDER: z.enum(['console', 'resend', 'smtp']).default('console'),
  EMAIL_FROM: z.string().default('Mobile Planet <no-reply@mobileplanet.test>'),
  EMAIL_USER: z.string().optional(), // SMTP username (e.g. the Gmail address)
  EMAIL_PASS: z.string().optional(), // SMTP password / Gmail app password
  EMAIL_HOST: z.string().default('smtp.gmail.com'),
  EMAIL_PORT: z.coerce.number().int().positive().default(465),

  // Cloudinary (media). All three required to enable image upload.
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  // Razorpay (TEST keys in dev). Order-create needs KEY_ID + KEY_SECRET;
  // webhook verification needs WEBHOOK_SECRET. All optional — COD works without them.
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  // RazorpayX virtual account the COD refund payouts are debited from.
  // Without it, payouts run in offline/test mode (like the other Razorpay flows).
  RAZORPAYX_ACCOUNT_NUMBER: z.string().optional(),

  // Public storefront origin — used to build links in transactional emails.
  WEB_URL: z.string().default('http://localhost:3000'),

  // Company identity (printed on invoices). Override with the real values.
  STORE_LEGAL_NAME: z.string().default('Mobile Planet'),
  STORE_GSTIN: z.string().default('27AAAAA0000A1Z5'),
  STORE_ADDRESS: z.string().default('Shop 12, Lane 5, Koregaon Park, Pune, Maharashtra - 411001'),
  STORE_CONTACT: z.string().default('+91 20 4123 4567 | support@mobileplanet.in'),

  // Tax / fulfilment
  STORE_STATE: z.string().default('Maharashtra'),
  GST_RATE: z.coerce.number().nonnegative().default(18), // percent, GST-inclusive pricing
  FREE_SHIPPING: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  SHIPPING_FEE: z.coerce.number().int().nonnegative().default(4900), // paise, if not free
  INVOICE_DIR: z.string().default('invoices'),

  // Seed
  SEED_ADMIN_MOBILE: z.string().default('+919999900000'),

  // Secret key that authorises creating staff accounts (admin/catalog/ops) via
  // /api/auth/staff-signup and the /admin-setup page. Unset → feature disabled.
  ADMIN_SETUP_KEY: z.string().min(12).optional(),

  // Observability: Sentry error tracking (unset → disabled).
  SENTRY_DSN: z.string().url().optional(),

  // Store finder: external pincode geocoder (OpenStreetMap Nominatim-compatible).
  // Results are cached in Mongo; set GEOCODER_URL='' to disable external calls
  // (the finder then falls back to pincode-prefix approximation).
  GEOCODER_URL: z.string().default('https://nominatim.openstreetmap.org/search'),
  GEOCODER_TIMEOUT_MS: z.coerce.number().int().positive().default(4000),

  // Carrier: 'internal' = manual ops console; 'bluedart' = Blue Dart (DHL
  // eCommerce India) API Suite. Blue Dart bookings fall back to internal when
  // the API call fails, so checkout never breaks.
  CARRIER_PROVIDER: z.enum(['internal', 'bluedart']).default('internal'),
  BLUEDART_BASE_URL: z
    .string()
    .default('https://apigateway-sandbox.bluedart.com/in/transportation'),
  BLUEDART_CLIENT_ID: z.string().optional(), // APIGEE consumer key
  BLUEDART_CLIENT_SECRET: z.string().optional(), // APIGEE consumer secret
  // Profile credentials Blue Dart issues separately (waybill/tracking calls).
  BLUEDART_LOGIN_ID: z.string().optional(),
  BLUEDART_LICENSE_KEY: z.string().optional(),
  BLUEDART_API_TYPE: z.string().default('S'),
  BLUEDART_CUSTOMER_CODE: z.string().optional(), // billing customer code (CRC)
  BLUEDART_ORIGIN_AREA: z.string().default('PNQ'), // must match shipper pincode region
  BLUEDART_SHIPPER_PINCODE: z.string().default('411001'),
  BLUEDART_SHIPPER_MOBILE: z.string().default('9999999999'),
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

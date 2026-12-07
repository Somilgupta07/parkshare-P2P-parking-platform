import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().default(30),
  OTP_SECRET: z.string().min(16, 'must be at least 16 characters'),
  OTP_TTL_SECONDS: z.coerce.number().default(300),
  OTP_DEV_ECHO: z.enum(['true', 'false']).default('false'),
  SMS_PROVIDER: z.string().default('console'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  ADMIN_PHONE: z.string().default('+919999999999'),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  COMMISSION_PERCENT: z.coerce.number().min(0).max(50).default(12),
  TIMEZONE: z.string().default('Asia/Kolkata'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const isProd = parsed.data.NODE_ENV === 'production';
const d = parsed.data;
if (d.SMS_PROVIDER === 'twilio' && !(d.TWILIO_ACCOUNT_SID && d.TWILIO_AUTH_TOKEN && d.TWILIO_FROM)) {
  console.error('SMS_PROVIDER=twilio needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM');
  process.exit(1);
}
export const env = {
  ...parsed.data,
  isProd,
  cloudinaryEnabled: Boolean(parsed.data.CLOUDINARY_CLOUD_NAME && parsed.data.CLOUDINARY_API_KEY && parsed.data.CLOUDINARY_API_SECRET),
  razorpayEnabled: Boolean(parsed.data.RAZORPAY_KEY_ID && parsed.data.RAZORPAY_KEY_SECRET),
  otpDevEcho: !isProd && parsed.data.OTP_DEV_ECHO === 'true',
  clientOrigins: parsed.data.CLIENT_URL.split(',').map((s) => s.trim()),
};

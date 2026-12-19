import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().default(8080),
    FE_URL: z.url(),
    DATABASE_URL: z.url(),
    REDIS_URL: z.url(),
    JWT_SECRET: z.string().min(32),
    RESEND_API_KEY: z.string().optional(),
    MAIL_FROM: z.string().optional(),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    GOOGLE_REDIRECT_URI: z.url().optional(),
    PWNED_PASSWORD_THRESHOLD: z.coerce.number().int().min(0).default(10),
    // Chỉ bật khi API đứng sau reverse proxy, không thì client tự ghi X-Forwarded-For để giả IP
    TRUST_PROXY: z.stringbool().default(false),
    CLOUDINARY_CLOUD_NAME: z.string().min(1),
    CLOUDINARY_API_KEY: z.string().min(1),
    CLOUDINARY_API_SECRET: z.string().min(1),
    // Container lọc lời bình (ViHateT5), chỉ trong mạng nội bộ docker-compose
    MODERATION_URL: z.url().default('http://moderation:8000'),
  })
  .superRefine((value, context) => {
    if (value.RESEND_API_KEY && !value.MAIL_FROM) {
      context.addIssue({
        code: 'custom',
        path: ['MAIL_FROM'],
        message: 'Required when RESEND_API_KEY is set',
      });
    }

    if (value.NODE_ENV === 'production' && !value.RESEND_API_KEY) {
      context.addIssue({
        code: 'custom',
        path: ['RESEND_API_KEY'],
        message: 'Required in production',
      });
    }

    if (value.NODE_ENV === 'production' && !value.GOOGLE_REDIRECT_URI) {
      context.addIssue({
        code: 'custom',
        path: ['GOOGLE_REDIRECT_URI'],
        message: 'Required in production',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(
    `Config validation error: ${parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join(', ')}`,
  );
}

export const env = {
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  feUrl: parsed.data.FE_URL,
  databaseUrl: parsed.data.DATABASE_URL,
  redisUrl: parsed.data.REDIS_URL,
  jwtSecret: parsed.data.JWT_SECRET,
  resendApiKey: parsed.data.RESEND_API_KEY,
  mailFrom: parsed.data.MAIL_FROM,
  googleClientId: parsed.data.GOOGLE_CLIENT_ID,
  googleClientSecret: parsed.data.GOOGLE_CLIENT_SECRET,
  pwnedPasswordThreshold: parsed.data.PWNED_PASSWORD_THRESHOLD,
  trustProxy: parsed.data.TRUST_PROXY,
  cloudinaryCloudName: parsed.data.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: parsed.data.CLOUDINARY_API_KEY,
  cloudinaryApiSecret: parsed.data.CLOUDINARY_API_SECRET,
  moderationUrl: parsed.data.MODERATION_URL,
  googleRedirectUri:
    parsed.data.GOOGLE_REDIRECT_URI ??
    `http://localhost:${parsed.data.PORT}/api/auth/google/callback`,
};

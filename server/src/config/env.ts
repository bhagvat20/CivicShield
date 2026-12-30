import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/civicshield',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  autoSeedEmptyDb: process.env.AUTO_SEED_EMPTY_DB !== 'false',
  jwtSecret: process.env.JWT_SECRET || 'civicshield_fallback_dev_secret_change_in_prod_32c',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  uploadDir: path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads/evidence'),
  maxFileSizeBytes: Number(process.env.MAX_FILE_SIZE_MB || 5) * 1024 * 1024,
  slaCronSchedule: process.env.SLA_CRON_SCHEDULE || '*/2 * * * *',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'CivicShield Operations <noreply@civicshield.gov>',
  },
  ai: {
    provider: process.env.AI_PROVIDER || 'none',
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || '',
  },
};

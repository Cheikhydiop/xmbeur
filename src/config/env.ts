import dotenv from 'dotenv';

dotenv.config();

export const env = {
  // Server
  PORT: parseInt(process.env.PORT || '3000'),
  NODE_ENV: process.env.NODE_ENV || 'development',

  // Database
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/better-db',

  // JWT
  JWT_SECRET: process.env.JWT_SECRET || 'your-secret-key',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'your-refresh-secret',

  // CORS
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',

  // Payment Providers
  WAVE_API_URL: process.env.WAVE_API_URL,
  WAVE_API_KEY: process.env.WAVE_API_KEY,
  ORANGE_MONEY_API_URL: process.env.ORANGE_MONEY_API_URL,
  ORANGE_MONEY_API_KEY: process.env.ORANGE_MONEY_API_KEY,

  // Redis
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',

  // Email
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '587'),
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,

  // SMS
  SMS_PROVIDER: process.env.SMS_PROVIDER || 'twilio',
  SMS_API_KEY: process.env.SMS_API_KEY,

  // Debug
  DEBUG: process.env.DEBUG === 'true',
};

export default env;

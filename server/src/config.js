import 'dotenv/config';
import crypto from 'crypto';
import path from 'path';

const prod = process.env.NODE_ENV === 'production';
if (prod && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET (32+ chars) is required in production');
}
if (prod && !process.env.MONGODB_URI) throw new Error('MONGODB_URI is required in production');

export const config = {
  prod,
  port: Number(process.env.PORT || 5000),
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, ''),
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET && process.env.JWT_SECRET !== 'change-me-to-a-long-random-string'
    ? process.env.JWT_SECRET
    : crypto.randomBytes(32).toString('hex'),
  admin: {
    email: (process.env.ADMIN_EMAIL || 'admin@time2cart.com').toLowerCase(),
    password: process.env.ADMIN_PASSWORD || 'ChangeMe@12345',
    name: process.env.ADMIN_NAME || 'Time2Cart Admin',
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  s3: {
    bucket: process.env.AWS_S3_BUCKET || '',
    region: process.env.AWS_REGION || 'ap-south-1',
  },
  storageDir: path.resolve(process.env.STORAGE_DIR || './private-storage'),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB || 200) * 1024 * 1024,
};
config.razorpayEnabled = !!(config.razorpay.keyId && config.razorpay.keySecret);
config.mockPayments = !config.razorpayEnabled && !prod;

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { connectDb } from './db.js';
import { seed } from './seed.js';
import { startJobs } from './jobs.js';
import { seedDemo } from './seedDemo.js';
import { storage } from './utils/storage.js';
import publicRoutes from './routes/public.js';
import libraryRoutes from './routes/library.js';
import paymentRoutes, { webhookHandler } from './routes/payments.js';
import adminRoutes from './routes/admin.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
app.use(cors({ origin: config.clientUrl }));
app.use(compression());
app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), webhookHandler);
app.use(express.json({ limit: '1mb' }));
// strip NoSQL operator injection ($ / dotted keys) from bodies and queries
const clean = (o) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (k.startsWith('$') || k.includes('.')) delete o[k]; else clean(o[k]); } };
app.use((req, _res, next) => { clean(req.body); clean(req.query); next(); });
app.use('/api', rateLimit({ windowMs: 15 * 60e3, limit: 1500, standardHeaders: true, legacyHeaders: false }));
app.use('/api/library/access', rateLimit({ windowMs: 15 * 60e3, limit: 30 }));
app.use('/api/payments/order', rateLimit({ windowMs: 15 * 60e3, limit: 30 }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/payments', paymentRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', publicRoutes);
app.use('/api', (_req, res) => res.status(404).json({ message: 'Not found' }));

// Optionally serve the built client (single-host deployment)
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.use((req, res, next) => (req.method === 'GET' && !req.path.startsWith('/api') ? res.sendFile(path.join(dist, 'index.html')) : next())); }

app.use((err, _req, res, _next) => {
  const status = err.status || (['ValidationError', 'CastError'].includes(err.name) ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? 'Something went wrong' : err.message, code: err.code });
});

await connectDb();
await seed();
if (process.env.DEMO_DATA === 'true') await seedDemo();
startJobs();
app.listen(config.port, () => console.log(`Time2Cart API on :${config.port} | storage: ${storage.name} | payments: ${config.razorpayEnabled ? 'razorpay' : config.mockPayments ? 'MOCK (dev)' : 'disabled'}`));

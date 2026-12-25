import express, { type NextFunction, type Request, type Response } from 'express';
import cors, { type CorsOptions } from 'cors';
import type { Pool } from 'pg';
import { pool } from './db';
import adminVerificationRouter from './routes/adminVerification';
import documentsRouter from './routes/documents';
import verificationUploadRouter from './routes/verificationUpload';
import adminAuditRouter from './routes/adminAudit';
import marketplaceRouter from './routes/marketplace';
import adminControlRouter from './routes/adminControl';
import marketplaceChatRouter from './routes/marketplaceChat';
import billingRouter from './routes/billing';
import authRouter from './routes/auth';
import { otpRouter } from './routes/otp';
import { jwtAuthMiddleware } from './middleware/jwtAuth';
import { adminOnly } from './middleware/adminOnly';
import type { AuthenticatedRequest, AuthUser } from './types';

const app = express();
const port = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

const normalizeOrigin = (value: string): string =>
  value.trim().replace(/\/+$/, '');

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }
    const normalized = normalizeOrigin(origin);
    if (allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    console.warn(
      `[CORS blocked] Origin: ${origin} | Allowed: ${allowedOrigins.join(', ')}`
    );
    return callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  optionsSuccessStatus: 204,
};

// 1. CORS و preflight أولاً قبل أي middleware آخر
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(express.json({ limit: '12mb' }));

// 2. تخطّي jwtAuthMiddleware على طلبات OPTIONS
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return jwtAuthMiddleware(req, res, next);
});

// إرفاق اتصال قاعدة البيانات + السماح بـ x-mock-user في بيئة التطوير فقط
app.use(
  (
    req: AuthenticatedRequest & { db?: Pool },
    _res: Response,
    next: NextFunction
  ) => {
    req.db = pool;

    if (!isProduction) {
      const headerUser = req.header('x-mock-user');
      if (headerUser && !req.user) {
        try {
          req.user = JSON.parse(headerUser) as AuthUser;
        } catch {
          req.user = undefined;
        }
      }
    }

    next();
  }
);

app.get('/health', async (_req: Request, res: Response) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: 'connected' });
  } catch (err) {
    console.error('Healthcheck DB error:', err);
    res.status(503).json({ ok: false, db: 'disconnected' });
  }
});

// Admin routes
app.use('/api/admin', adminOnly, adminControlRouter);
app.use('/api/admin', adminOnly, adminVerificationRouter);
app.use('/api/admin', adminOnly, documentsRouter);
app.use('/api/admin', adminOnly, adminAuditRouter);

// Public / Authenticated API routes
app.use('/api', verificationUploadRouter);
app.use('/api', marketplaceRouter);
app.use('/api/marketplace', marketplaceChatRouter);
app.use('/api/billing', billingRouter);
app.use('/auth', authRouter);
app.use('/auth/otp', otpRouter);

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not Found' });
});

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err.message === 'Origin not allowed by CORS') {
    res.status(403).json({ error: err.message });
    return;
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

const server = app.listen(port, () => {
  console.log(`Backend listening on port ${port}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}, shutting down...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

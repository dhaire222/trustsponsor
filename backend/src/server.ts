import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { Pool } from 'pg';
import adminVerificationRouter from './routes/adminVerification';
import documentsRouter from './routes/documents';
import verificationUploadRouter from './routes/verificationUpload';
import adminAuditRouter from './routes/adminAudit';
import marketplaceRouter from './routes/marketplace';
import adminControlRouter from './routes/adminControl';
import marketplaceChatRouter from './routes/marketplaceChat';
import billingRouter from './routes/billing';
import { otpRouter } from './routes/otp';
import { jwtAuthMiddleware } from './middleware/jwtAuth';
import { adminOnly } from './middleware/adminOnly';
import { AuthUser } from './types';

const app = express();
const port = Number(process.env.PORT ?? 3000);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  })
);

app.use(express.json({ limit: '12mb' }));
app.use(jwtAuthMiddleware);

// DB pool and temporary mock auth (replace with real JWT/Session verification)
app.use((req: Request & { db?: Pool }, _res: Response, next: NextFunction) => {
  req.db = pool;
  const headerUser = req.header('x-mock-user');
  if (headerUser && !req.user) {
    try {
      req.user = JSON.parse(headerUser) as AuthUser;
    } catch {
      req.user = undefined;
    }
  }
  next();
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.use('/api/admin', adminOnly, adminControlRouter);
app.use('/api/admin', adminOnly, adminVerificationRouter);
app.use('/api/admin', adminOnly, documentsRouter);
app.use('/api/admin', adminOnly, adminAuditRouter);
app.use('/api', verificationUploadRouter);
app.use('/api', marketplaceRouter);
app.use('/api/marketplace', marketplaceChatRouter);
app.use('/api/billing', billingRouter);
app.use('/auth/otp', otpRouter);

app.listen(port, () => {
  console.log(`Backend listening on port ${port}`);
});

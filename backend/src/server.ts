import express, { Request, Response, NextFunction } from 'express';
import { Pool } from 'pg';
import adminVerificationRouter from './routes/adminVerification';
import documentsRouter from './routes/documents';
import verificationUploadRouter from './routes/verificationUpload';
import adminAuditRouter from './routes/adminAudit';
import marketplaceRouter from './routes/marketplace';
import { jwtAuthMiddleware } from './middleware/jwtAuth';
import { AuthUser } from './types';

const app = express();
const port = Number(process.env.PORT ?? 3000);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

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

app.use('/api/admin', adminVerificationRouter);
app.use('/api/admin', documentsRouter);
app.use('/api/admin', adminAuditRouter);
app.use('/api', verificationUploadRouter);
app.use('/api', marketplaceRouter);

app.listen(port, () => {
  console.log(`Backend listening on port ${port}`);
});

import { Router, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Pool } from 'pg';

const router = Router();

router.post('/login', async (req: Request & { db?: Pool }, res: Response) => {
  try {
    const { email, phone } = req.body as { email?: string; phone?: string };
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      res.status(500).json({ error: 'JWT_SECRET is not configured' });
      return;
    }
    if (!email && !phone) {
      res.status(400).json({ error: 'email or phone is required' });
      return;
    }
    if (!req.db) {
      res.status(500).json({ error: 'Database not available' });
      return;
    }

    const result = await req.db.query(
      `SELECT id, role, is_active FROM public.users WHERE ($1::text IS NOT NULL AND email = $1) OR ($2::text IS NOT NULL AND phone = $2) LIMIT 1`,
      [email ?? null, phone ?? null]
    );

    const user = result.rows[0];
    if (!user || !user.is_active) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Admin role required' });
      return;
    }

    const token = jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '24h' });
    res.json({ token, user: { id: user.id, role: user.role } });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

export default router;

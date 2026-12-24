router.post('/users', async (req: Request & { db?: Pool }, res: Response) => {
  try {
    const db = req.db;
    if (!db) {
      return res.status(500).json({ error: 'قاعدة البيانات غير متاحة' });
    }

    const {
      email,
      phone,
      display_name,
      role = 'promoter',
      email_verified = false,
      phone_verified = false,
    } = req.body ?? {};

    if (!email && !phone) {
      return res
        .status(400)
        .json({ error: 'يجب إدخال بريد إلكتروني أو رقم هاتف' });
    }

    const allowedRoles = ['promoter', 'organization', 'admin', 'super_admin'];
    const safeRole = allowedRoles.includes(role) ? role : 'promoter';

    const result = await db.query(
      `INSERT INTO users (email, phone, display_name, role, email_verified, phone_verified)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, phone, display_name, role, email_verified, phone_verified`,
      [
        email ? String(email).trim().toLowerCase() : null,
        phone ? String(phone).trim() : null,
        display_name ? String(display_name).trim() : null,
        safeRole,
        Boolean(email_verified),
        Boolean(phone_verified),
      ]
    );

    return res.status(201).json({ ok: true, user: result.rows[0] });
  } catch (err: any) {
    if (err?.code === '23505') {
      return res
        .status(409)
        .json({ error: 'الحساب موجود مسبقاً بنفس البريد أو الهاتف' });
    }
    console.error('Admin create user error:', err);
    return res.status(500).json({ error: 'تعذر إنشاء الحساب الجديد' });
  }
});

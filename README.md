# TrustSponsor Platform

منصة ربط الأندية الرياضية والمؤسسات بالمروجين/الوكلاء مع نظام تحقق (KYC/KYB)، صلاحيات (RBAC)، وسجل تدقيق غير قابل للتعديل (`audit_logs`).

## الهيكل
- `backend/`: خادم Node.js / TypeScript (Express + PostgreSQL + JWT + مسارات التحقق والوثائق والتدقيق).
- `PostgreSQL/schema.sql`: مخطط قاعدة البيانات وقواعد منع تعديل أو حذف `audit_logs`.
- `admin-panel/index.html`: لوحة مراجعة التحقق وعرض سجل التدقيق.
- `mobile/`: تطبيق React Native / Expo لرفع وثائق التحقق.

## التشغيل
1. نفّذ `PostgreSQL/schema.sql` على قاعدة بيانات PostgreSQL.
2. انسخ `backend/.env.example` إلى `backend/.env` وضع القيم الحقيقية.
3. داخل `backend`:
   - `npm install`
   - `npm run build`
   - `npm start`

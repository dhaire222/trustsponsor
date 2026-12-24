# TrustSponsor Platform

منصة ربط الأندية الرياضية والمؤسسات بالمروجين/الوكلاء مع نظام تحقق (KYC/KYB)، صلاحيات (RBAC)، وسجل تدقيق (`audit_logs`) غير قابل للتعديل.

## الهيكل
- `backend/`: خادم Node.js / TypeScript (`Express` + `PostgreSQL` + `JWT` + مسارات التحقق والوثائق والسوق والفوترة وOTP والتدقيق).
- `PostgreSQL/schema.sql`: المخطط الأساسي لقاعدة البيانات وقواعد منع تعديل أو حذف `audit_logs`.
- `PostgreSQL/002_marketplace_chat_premium.sql`: توسعات السوق والمحادثات والملفات الشخصية والاشتراكات والمدفوعات.
- `admin-panel/index.html`: لوحة مراجعة التحقق وعرض سجل التدقيق.
- `src/api/client.ts` / `mobile/`: عميل واجهة برمجة التطبيقات وتطبيق React Native / Expo.

## التشغيل
1. نفّذ `PostgreSQL/schema.sql` على قاعدة بيانات PostgreSQL (ثم `PostgreSQL/002_marketplace_chat_premium.sql` عند الحاجة).
2. انسخ `backend/.env.example` إلى `backend/.env` وضع القيم الحقيقية.
3. داخل `backend/`:
   - `npm install`
   - `npx tsc --noEmit`
   - `npm run build`
   - `npm start`

# Cloud Subscription Management System

نظام إدارة الاشتراكات السحابية مبني باستخدام Node.js + Express + TypeScript + Prisma + MariaDB في الخلفية، و React + Vite + TypeScript + Tailwind CSS + shadcn/ui في الواجهة الأمامية.

## المتطلبات البرمجية

- Node.js >= 20
- npm >= 10
- MariaDB >= 10.6

## إعداد قاعدة البيانات (MariaDB)

1. تأكد من تشغيل خدمة MariaDB:
   ```bash
   sudo systemctl start mariadb
   ```
2. أنشئ قاعدة البيانات `cloud_subscription` بالترميز `utf8mb4`:
   ```sql
   CREATE DATABASE IF NOT EXISTS cloud_subscription
     CHARACTER SET utf8mb4
     COLLATE utf8mb4_unicode_ci;
   ```
3. أنشئ مستخدم تطبيق ومنحه الصلاحيات على قاعدة البيانات:
   ```sql
   CREATE USER IF NOT EXISTS 'your_user'@'localhost' IDENTIFIED BY 'your_password';
   GRANT ALL PRIVILEGES ON cloud_subscription.* TO 'your_user'@'localhost';
   FLUSH PRIVILEGES;
   ```

## متغيرات البيئة

انسخ ملف `backend/.env.example` إلى `backend/.env` وعدّل القيم:

```env
PORT=3000
NODE_ENV=development
DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/cloud_subscription"
```

## خطوات التثبيت والتشغيل

### الخلفية (Backend)

```bash
cd backend
npm install
npx prisma generate
npm run dev      # تشغيل بيئة التطوير
npm run build    # بناء نسخة الإنتاج
npm start        # تشغيل نسخة الإنتاج
```

### الواجهة الأمامية (Frontend)

```bash
cd frontend
npm install
npm run dev      # تشغيل بيئة التطوير
npm run build    # بناء نسخة الإنتاج
```

- **نظام التصميم (Design System):** موثق في [documentation/FRONTEND_DESIGN_SYSTEM.md](documentation/FRONTEND_DESIGN_SYSTEM.md)، ويمكن معاينة المكونات محلياً عبر المسار `/components`.

## التحقق من الاتصال بقاعدة البيانات

بعد تشغيل الخلفية، افتح أو استعلم عن نقطة الفحص:

```bash
curl http://localhost:3000/api/health
```

الاستجابة المتوقعة عند نجاح الاتصال:
```json
{
  "status": "ok",
  "service": "cloud-subscription-backend",
  "database": "connected"
}
```

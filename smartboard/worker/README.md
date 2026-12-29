# SMART BOARD - الخادم وقاعدة بيانات D1

هذا المجلد يحتوي على الخادم (Cloudflare Worker) وقاعدة البيانات (D1) التي تحفظ طلبات الصيانة وتقارير الفنيين وحسابات الدخول.
الصفحات الأمامية في `smartboard/` لا تحتفظ بأي بيانات، وتتصل بهذا الخادم فقط.

## الإعداد لمرة واحدة

من جهازك (يلزم تثبيت Node.js):

```bash
cd smartboard/worker
npm install -g wrangler        # أو استخدم npx
npx wrangler login             # يفتح المتصفح لربط حساب Cloudflare

# 1) إنشاء قاعدة بيانات D1
npx wrangler d1 create smartboard
# انسخ قيمة database_id من الناتج وضعها في wrangler.toml

# 2) إنشاء الجداول
npx wrangler d1 execute smartboard --remote --file=schema.sql

# 3) مفتاح المدير السري (اختر قيمة طويلة وخزّنها في مكان آمن)
npx wrangler secret put ADMIN_TOKEN

# 4) نشر الخادم
npx wrangler deploy
```

بعد النشر سيظهر رابط مثل `https://smartboard-api.<your-subdomain>.workers.dev`.
ضع هذا الرابط في `smartboard/config.js` في قيمة `API_BASE`.

## إنشاء حسابات الدخول

لكل فني أو موظف دعم حساب باسم مستخدم ورقم دخول (4 أرقام على الأقل):

```bash
curl -X POST https://smartboard-api.<your-subdomain>.workers.dev/api/admin/users \
  -H "content-type: application/json" \
  -H "x-admin-token: ADMIN_TOKEN_الذي_اخترته" \
  -d '{"username":"tech1","pin":"1234","role":"tech","display_name":"أحمد الفني"}'

curl -X POST https://smartboard-api.<your-subdomain>.workers.dev/api/admin/users \
  -H "content-type: application/json" \
  -H "x-admin-token: ADMIN_TOKEN_الذي_اخترته" \
  -d '{"username":"support1","pin":"4321","role":"support","display_name":"فريق الدعم"}'
```

الأدوار:
- `tech`: يرى الطلبات المعيّنة له فقط، ويسجل تقارير التركيب والصيانة.
- `support`: يرى كل الطلبات، ويعيّن الفني ويغيّر الحالة، ويرى كل التقارير.

## ملاحظات أمنية

- الحسابات تُحفظ بكلمة مرور مشفّرة (PBKDF2)، ولا يُحفظ رقم الدخول كما هو.
- أرقام الدخول القصيرة سهلة التخمين. ننصح بأرقام أطول (6 أرقام أو أكثر) للحسابات الحساسة.
- الخادم لا يحدّ عدد محاولات الدخول الخاطئة حالياً.
- جلسات الدخول تنتهي تلقائياً بعد 12 ساعة.
- لا تضع `ADMIN_TOKEN` في أي ملف من الموقع، بل احفظه فقط عبر `wrangler secret`.

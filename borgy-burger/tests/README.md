# اختبارات النسخة v16.14.54

بتشتغل محلياً على نسخة `_cloudflare` بعد ما تشغّل سيرفر ستاتيك:

```bash
python3 -m http.server 8080 --bind 0.0.0.0 --directory _cloudflare
```

بعدين (محتاجة `jsdom`):

```bash
cd /path/to/repo
node borgy-burger/tests/local54.js      # 26 فحص: الملفات + تشغيل التطبيق + الأقسام + الطاولات + الضريبة
node borgy-burger/tests/localfull.js    # 10 فحص: طلب كامل (بيع → خصم مخزون → تقارير → فاتورة 12%)
node borgy-burger/tests/locallogin.js   # 3 فحص: الدخول بكلمة السر الصح + رفض الغلط
node borgy-burger/tests/cats54.js       # 10 فحص: الأقسام الديناميكية ووصول كل الأصناف
node borgy-burger/tests/vat54.js        # 3 فحص: لافتة الضريبة بتتغير مع الإعدادات
node borgy-burger/tests/menu54.js       # 7 فحص: أقسام إدارة المنيو (تعديل/إضافة/فلتر)
```

كل الاختبارات دي بتقرا نفس البايتات اللي السيرفر بيبعتها (مش الملف من الديسك مباشرة)،
وبتتأكد إن `index.html` و `borgy.html` متطابقين بايت ببايت مع اللي في الريبو.

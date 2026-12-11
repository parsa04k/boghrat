# بازی آبجو آنلاین (Node 22.13+، بدون وابستگی)

## اجرای محلی
`cp .env.example .env`، مقدار `ADMIN_PASSWORD` را بنویسید (حداقل ۷ کاراکتر)، سپس `node --env-file=.env server.js`. تست: `npm test`

## متغیرهای محیطی
- `ADMIN_PASSWORD`: الزامی. در گیت‌هاب ذخیره نشود.
- `PORT`: پیش‌فرض 3000 (Render خودش تعیین می‌کند).
- `DATA_DIR`: محل دیتابیس؛ در Docker برابر `/data`.

## Docker
    docker build -t beer .
    docker run -d -p 3000:3000 -e ADMIN_PASSWORD=... -v beerdata:/data beer

## انتشار روی Render
1. در Render گزینه New و سپس Blueprint را بزنید و این مخزن را انتخاب کنید (`render.yaml`).
2. مقدار `ADMIN_PASSWORD` را وارد و تأیید کنید.
3. دیسک ۱ گیگابایتی روی `/data` خودکار ساخته می‌شود. دیسک پلن پولی می‌خواهد و هزینه دارد.
4. ساخت دستی: Web Service با Docker، متغیر بالا، Disk با Mount Path `/data`، Health Check `/health`.

فقط یک instance اجرا کنید (SQLite). Migrationها هنگام شروع سرور اجرا می‌شوند.

## دسترسی
- ادمین: `/#admin` (ساخت اتاق، دادن کد، شروع بازی)
- بازیکن: `/` (کد اتاق، نام، نقش)
- بازیکنی که تب را ببندد: ادمین «آزاد کردن» نقش را بزند تا دوباره وارد شود.
- نسخه آفلاین قبلی: `/offline`

## پشتیبان‌گیری
در Shell سرویس: `node backup.js`؛ فایل در `/data/backups` ساخته می‌شود. آن را با SCP به کامپیوتر خود منتقل کنید.
بازیابی: سرویس متوقف باشد، فایل پشتیبان جای `/data/beer.db` قرار گیرد و `beer.db-wal` و `beer.db-shm` حذف شوند.

## محدودیت‌ها
کارت «مزایده»، حالت ۳۰ دوره‌ای و زمان تصادفی ایونت پیاده نشده‌اند.

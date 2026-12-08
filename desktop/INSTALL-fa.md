# نصب Alpharouter روی Windows

## برای کاربر نهایی

1. فایل **`alpharouterclient.exe`** را اجرا کنید (همان نصب‌کنندهٔ NSIS با WebView2 bootstrapper).
2. روی فایل دوبار کلیک کنید.
3. اگر Windows از شما **اجازهٔ Administrator** خواست، تأیید کنید (نصب برای همهٔ کاربران روی این رایانه است).
4. مراحل ویزارد را طی کنید (Next → Install → Finish).
5. از **منوی Start** برنامه **Alpharouter** را باز کنید.
6. در اولین اجرا **آدرس سرور** سازمان را وارد کنید (مثلاً `https://alpharouter.company.local` یا `http://localhost:8080`).
7. با همان **نام کاربری و رمز وب** وارد شوید.

پس از اولین بار، برنامه مستقیم **فقط صفحهٔ چت** را باز می‌کند (بدون Administration و بدون ویزارد تکراری آدرس سرور). برای تغییر آدرس سرور فعلاً فایل `%AppData%\\Alpharouter\\config.json` را ویرایش کنید یا برنامه را یک‌بار حذف و دوباره نصب کنید.

اگر WebView2 روی سیستم نباشد، نصب‌کننده آن را به‌همراه برنامه نصب می‌کند.

## حذف نصب

**Settings → Apps → Installed apps** (یا Programs and Features) → **Alpharouter** → Uninstall.

## برای تیم فنی (ساخت فایل نصب)

```powershell
cd C:\path\to\alpha-router
.\scripts\build-windows-installer.ps1
```

خروجی اصلی برای توزیع به کاربران:

`desktop\src-tauri\target\release\bundle\nsis\Alpharouter_*-setup.exe`

فایل `.msi` در پوشهٔ `bundle\msi\` برای استقرار IT (GPO/SCCM) اختیاری است.
# BusETA / حمل‌ونقل عمومی تهران — مرجع کامل API

> بازیابی‌شده از مهندسی معکوس نسخه **4.4.1** (versionCode 441) — پکیج `com.neda.buseta`
> توسعه‌دهنده: MOD-IRAN (ارتباطات کنترل فراگستر) — تاریخ تحلیل: 2026-11-21
> همه اندپوینت‌ها تست زنده شده‌اند و پاسخ معتبر می‌دهند.

---

## آدرس پایه

```
https://application2.irantracking.com/modsapi/api/PublicTransport/
```

سرور پاسخ JSON می‌دهد؛ فیلدهای پاسخ **PascalCase** هستند.
هدر پیشنهادی: `Content-Type: application/json` + `Accept: application/json`

## سایر آدرس‌های کشف‌شده

| آدرس | کاربرد |
|---|---|
| `https://www.irantracking.com/ETAAPP/ANDROID/` | GET — نام فایل دیتابیس آماده فعلی (الان: `ECF2405141154.sqlite.gz`) |
| `https://www.irantracking.com/ETAAPP/ANDROID/ECF2405141154.sqlite.gz` | دیتابیس آماده اولیه (2.5MB پس از بازکردن gzip) — 474 مسیر، 4759 ایستگاه |
| `http://www.irantracking.com/mobile/privacypolicy.html` | سیاست حریم خصوصی |
| `https://sat.neshanmap.ir/v1.0/{zoom}/{x}/{y}` | تایل ماهواره‌ای نقشه (بدون کلید) |
| `https://api.neshan.org/` | سرویس‌های نشان (مسیریابی — نیازمند Api-Key؛ در این اپ استفاده نشده) |
| `https://tehranbus.firebaseio.com` | پروژه Firebase |
| کافه‌بازار (کلاینت): `https://api.cafebazaar.ir/rest-v1/process/AppDownloadInfoRequest` | دریافت لینک مستقیم APK از بازار |

---

## ۱) اندپوینت‌های عمومی (بدون احراز هویت)

### GET `/AndroidAppVersion`
اطلاعات نسخه اجباری/آخر + لینک‌های مارکت + پیام حالت تعمیرات.

```json
{
  "MinimumAppVersion": "107",
  "MinimumAppVersionMSG": "کاربر گرامی، نسخه نرم‌افزار ...",
  "LastAppVersion": "107",
  "LastAppVersionMSG": "...",
  "LastAndroidAppLinkBazar": "bazaar://details?id=com.neda.buseta",
  "LastAndroidAppLinkGooglePlay": "https://play.google.com/store/apps/details?id=com.neda.buseta",
  "MaintenanceModeMessage": ""
}
```

### POST `/LastRoutesStationsUpdate` — همگام‌سازی دلتای شبکه اتوبوس
بدنه: `{ "serverTime": <epoch ms> }`

- `serverTime = 0` → خطای 400 («اشکال در ساختار دیتای ورودی»)
- بازه‌ی قابل قبول: حدود **600–649 روز اخیر** (قدیمی‌تر → HTTP 500)
- برای اولین بار: دیتابیس آماده از `ETAAPP/ANDROID` دانلود می‌شود؛ بعدش همین اندپوینت فقط تغییرات را می‌دهد.

پاسخ:
```json
{
  "ServerTime": 1795257681196,
  "Routes": [{
    "RouteID": 537255235967,
    "RouteCode": 243,
    "Direction": "B",          // B یا 66/82 (کد جهت)
    "RouteType": 0,
    "OriginationName": "پایانه دکتر شهید فیاض",
    "DestinationName": "شهرک توحید",
    "RouteColor": null,
    "Vertices": "51.414246,35.685271;51.414237,35.684625;...",  // polyline با ; جدا (lng,lat)
    "EditType": 2              // نوع تغییر (اینsert/update/delete)
  }],
  "Stations": [{
    "StationCode": 5003,
    "StationName": "پایانه شهید فیاض بخش شهرک نوحید",
    "Longitude": 51.41424693,
    "Latitude": 35.68527184,
    "Address": ""
  }],
  "RouteStations": [{
    "RouteID": 537255235967,
    "Route": null,
    "StationCode": 5003,
    "StationOrder": 1,
    "IsLastStation": 0
  }]
}
```
اندازه دامپ 600روزه: ~3.9MB شامل 294 مسیر / 3766 ایستگاه / 6227 رابطه.

### POST `/SubwayRoutesStations`
بدنه: `{}` — در تست‌های ما همیشه لیست خالی برگرداند (احتمالاً روی سرور از کار افتاده؛ اپِ فعلی هم عملاً از آن دیتای تازه نمی‌گیرد).

### POST `/BusStopETA` — زمان رسیدن زنده اتوبوس ⭐
```json
// درخواست
{ "BusStopCode": "5003" }
// پاسخ
[{
  "ErrorText": null,
  "BusStopCode": "5003",
  "RouteCode": "243",
  "RouteType": 2,
  "OriginationName": "پایانه دکتر شهید فیاض",
  "DestinationName": "شهرک توحید",
  "Order": "1",
  "Details": [{ "ETA": " 1 دقيقه", "ETAValue": 1, "ETAValueText": "1", "NickName": "-1" }]
}]
```

### POST `/BusStationStaticTimeTable` — جدول زمان‌بندی ایستگاه
```json
// درخواست
{ "StationCode": 5003, "Route": { "RouteCode": 243, "Direction": "B" } }
// پاسخ
{
  "ValidUntil": 1795862675188,
  "CurrentDayType": 1,        // 1=عادی، (2=نیمه‌تعطیل؟)، 3=تعطیل
  "Normal":      [{ "StaticTime": "06:15" }, { "StaticTime": "06:30" }, ...],
  "HalfHoliday": [...],
  "Holiday":     [...]
}
```

### POST `/DurationToNextBusStops` — زمان سیر تا ایستگاه‌های بعد
```json
{ "StationCode": 5003, "Route": { "RouteCode": 243 } }
// پاسخ: [{ "Order":1, "BusStopCode":"5003", "DurationToNext":360 }, ...]  // ثانیه
```

### POST `/BusStopFeatures` — امکانات ایستگاه
`{ "BusStopCode": "5003" }` → سکو بریل، رمپ ویله‌چرخ، مانیتور، کارت‌خوان بریل، مسیر نابینایان ...

### POST `/BusStopNearPOIs` — مکان‌های اطراف ایستگاه
`{ "BusStopCode": "5003" }` → لیست POI با دسته/زیردسته/مختصات.

### POST `/SubwayStationETA` — زمان رسیدن زنده قطار ⭐
```json
{ "StationID": 5 }
// پاسخ (هر دو جهت)
[{
  "ID": 11, "StationID": 5, "RouteID": 3, "RouteCode": null,
  "OriginationName": "تجریش", "DestinationName": "کهریزک",
  "StationOrder": 11, "StationName": "شهید مفتح",
  "Details": [{ "ETA": "2 دقیقه", "ETAValue": 2, "ETAValueText": "2" }]
}]
```
شناسه‌های ایستگاه مترو **عددی ترتیبی** هستند (1..~150). نمونه: 1=شهید حقانی، 5=شهید مفتح، 10=امام خمینی.

### POST `/SubwayStationStaticTimeTable`
`{ "RouteID": 1, "StationID": 5 }` → ساختار مثل جدول اتوبوس؛ فعلاً لیست‌های خالی برمی‌گرداند.

---

## ۲) اندپوینت‌های حساب کاربری (هدر `Authorization: <token>`)

جریان احراز هویت: ثبت‌نام با شماره موبایل → کد پیامکی → توکن.

| اندپوینت | متد/بدنه | توضیح |
|---|---|---|
| `/VerificationCode` | POST `{IMEI, MobileNo, SMSCode}` | تأیید کد → پاسخ شامل `Token`, `ID`, `FirstName`, `LastName`, `ErrorMessage` |
| `/VerificationRequest` | POST `{AppVersion, DeviceBrand, DeviceCPU, DeviceModel, DeviceScreenDensity, GooglePlayServicesVersion, IMEI, MobileNo, OSTypeID, OSVersion, PushNotificationID}` | درخواست ارسال کد فعال‌سازی |
| `/UserInfo` | POST + توکن | اطلاعات کاربر (`FirstName`, `LastName`, `MobileNo`) |
| `/EditUserInfo` | POST + توکن `{FirstName, LastName}` | ویرایش پروفایل |
| `/AddNotRegisteredUserPushNotificationID` | POST `{IMEI, PushNotificationID}` | ثبت شناسه پوش برای کاربر مهمان |
| `/UpdatePushNotificationID` | POST + توکن `{IMEI, PushNotificationID}` | بروزرسانی شناسه پوش |
| `/AllFavorites` | POST + توکن | لیست علاقه‌مندی‌ها |
| `/AddFavorite` | POST + توکن `{StationCode, RouteCode, StationType, Direction, NickName}` | افزودن |
| `/EditFavorite` | POST + توکن `{ID, NickName}` | ویرایش |
| `/DeleteFavorite` | POST + توکن `{ID}` | حذف |
| `/MessageTitles` | POST + توکن | عنوان‌های پیام‌ها |
| `/Messages` | POST + توکن `{StartIndex, MessageCount}` | پیام‌ها |
| `/MessagesRead` | POST + توکن `{LastMessageID}` | علامت‌گذاری خوانده‌شده |
| `/HasUnreadMessage` | POST + توکن | `{UnreadCount}` |
| `/AddMessage` | POST + توکن `{MessageTitleID, MessageBody}` | ارسال بازخورد |

---

## ۳) ساختار دیتابیس محلی (Room / SQLite)

جدول‌های اپ: `Stations`, `Routes`, `RouteStations`, `LastUpdate`, `Favorites`, `POI`

```sql
Stations(StationCode PK, StationName, Longitude, Latitude, Address)
Routes(RouteID PK, RouteCode, Direction, RouteType, OriginationName, DestinationName, Vertices)
RouteStations(RouteID, StationCode, StationOrder, IsLastStation)  -- PK(RouteID,StationCode)
LastUpdate(LastUpdateLong, LastUpdateDate)
```

- `Vertices`: مسیر خط به‌صورت `lng,lat;lng,lat;...`
- فایل `assets/poiData.sqlite`: جدول `poi(name, category, type, longitude, latitude)` با 908 رکورد (جست‌وجوی آفلاین مکان‌ها)
- دیتابیس پایه (دانلود اولین اجرا): `ECF2405141154.sqlite.gz` از `www.irantracking.com/ETAAPP/ANDROID/`

## ۴) پیکربندی نقشه (Neshan SDK / CARTO)

- لایسنس SDK: فایل `res/raw/neshan.license` (امضای RSA — به پکیج گره خورده)
- استایل آفلاین: `assets/styles_53.zip` و `assets/styles_custom.zip` (شامل فونت وزیر + آیکون‌ها + استایل CARTO) و `assets/custom/day_orig.xml`
- تایل آنلاین ماهواره‌ای: `https://sat.neshanmap.ir/v1.0/{zoom}/{x}/{y}` بدون کلید
- سرویس مسیریابی `api.neshan.org` در این اپ استفاده نشده است (کلید Api-Key ندارد)

## ۵) دریافت APK از کافه‌بازار (پروتکل کلاینت بازار)

```json
POST https://api.cafebazaar.ir/rest-v1/process/AppDownloadInfoRequest
{
  "properties": {
    "language": 2, "clientVersionCode": 1100301,
    "androidClientInfo": { "cpu": "x86,armeabi-v7a,armeabi", "sdkVersion": 33 },
    "clientVersion": "11.3.1", "isKidsEnabled": false
  },
  "singleRequest": {
    "appDownloadInfoRequest": { "downloadStatus": 1, "packageName": "com.neda.buseta", "referrers": [] }
  }
}
```
پاسخ → `singleReply.appDownloadInfoReply` شامل `token` و `cdnPrefix[]` →
لینک نهایی: `<cdnPrefix>apks/<token>.apk` (مثلاً `https://appcdn2.cafebazaar.ir/apks/....apk`)

جزئیات اپ از `.../process/AppDetailsV2Request` با بدنه‌ی مشابه و کلید `appDetailsV2Request.packageName`.

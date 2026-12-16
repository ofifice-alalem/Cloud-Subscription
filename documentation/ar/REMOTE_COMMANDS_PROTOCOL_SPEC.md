# مواصفة بروتوكول التواصل والأوامر عن بُعد (Cloud ↔ Local)

> **الحالة:** مواصفة البروتوكول الرسمية (بانتظار التنفيذ)  
> **النطاق:** منظومة الاشتراكات السحابية ↔ المنظومة المحلية (`Perfumes_v2`)  
> **النقل:** HTTPS (`TLS 1.2+`) عبر طلبات سحب دورية (`Pull-Based Requests`)  
> **التوافق مع قاعدة البيانات:** جداول `subscriptions` و`packages` و`remote_commands` و`subscription_logs` في `backend/prisma/schema.prisma`

---

## 1. نظرة عامة على المعمارية

نظراً لأن المنظومة السحابية تعمل على استضافة مشتركة (`Libyan Spider / Rodan`) ولأن المحلات قد تتعرض لانقطاعات مؤقتة في الإنترنت، **يعتمد التواصل بين السحابة والمحلي على طلبات HTTPS من الطرف المحلي**:

1. **الطرف السحابي (المرجع المعتمد):**
   - يحفظ بيانات العملاء والباقات والاشتراكات والأوامر والسجلات في MariaDB.
   - يُنشئ تلقائياً أوامر `sync_package` أو `kill_switch` في `remote_commands` عند حدوث تعديلات مؤثرة على الاشتراك أو العميل، أو عند إصدار أمر يدوي من الإدارة.
   - يوقّع كل استجابة مزامنة، وكل استجابة فحص WAN، وكل أمر صادر رقمياً باستخدام **المفتاح الخاص (`Private Key` - `Ed25519`)**.
2. **الطرف المحلي (`Perfumes_v2`):**
   - يتصل عند التفعيل الأول (ضغط زر التفعيل/المزامنة) لسحب إعدادات الاشتراك والباقة.
   - يتحقق دورياً من صلاحية الـ WAN عند قدوم طلبات خارجية عبر دومين Cloudflare Tunnel.
   - يستعلم عن الأوامر المعلقة/المستلمة، ويتحقق من التوقيع عبر **المفتاح العام (`Public Key`)** المدمج محلياً، ويحفظ الأمر وينفذه بشكل موثوق لا يقبل التكرار، ثم يرسل تأكيد الاستلام (`delivered`) ونتيجة التنفيذ (`executed` / `failed`).
   - يستمر في تشغيل عمليات البيع المحلية بصورة طبيعية إذا تعذر الوصول إلى السحابة مؤقتاً (`01-system-architecture.md`، `04-packages-and-subscriptions.md`).

---

## 2. المرجع السريع: السيناريوهات الثلاثة والأشكال النهائية للطلبات والردود

> **اختصار للمطور:** يحدّد كل سيناريو أدناه صراحةً: **من المُرسِل**، **من المُستقبِل**، **من المستفيد من الرد وماذا يفعل به**، وشكل الطلب/الرد الصحيح، **وجميع حالات الخطأ والرفض** الخاصة بذلك السيناريو.

### ترويسات المصادقة الموحدة (إلزامية في جميع طلبات `/api/local/*`)
```http
X-Domain: shop1.example.com
X-Activation-Code: ACT-SHOP1-9F3A
X-Device-Id: DEV-POS-001
Content-Type: application/json
```

---

### السيناريو 1: التفعيل الأول وسحب الباقة (زر المزامنة الأولية)
- **متى يحدث:** عند تثبيت المنظومة المحلية + Cloudflare Tunnel وربط الدومين، ثم ضغط العميل على زر **التفعيل / سحب البيانات**.
- **مُرسِل الطلب:** المنظومة المحلية (`Perfumes_v2`)
- **مُستقبِل الطلب:** منظومة الاشتراكات السحابية (`POST /api/local/subscription/sync`)
- **المستفيد من الرد وماذا يفعل به:** **المنظومة المحلية** تتحقق من `signature` و`serverTime`، ثم تحفظ `lan` و`wan` و`status` و`expiresAt` و`nextCheckAt` محلياً. *(وتقوم السحابة أيضاً بربط `deviceId` إذا كان `unbound`.)*

#### 1أ. الطلب
- **نقطة النهاية:** `POST /api/local/subscription/sync`
- **جسم الطلب:** `{}`

#### 1ب. الرد الصحيح (`200 OK`)
```json
{
  "status": "ok",
  "serverTime": "2026-12-16T13:00:00.000Z",
  "nextCheckAt": "2026-12-16T14:00:00.000Z",
  "algorithm": "Ed25519",
  "keyId": "k1",
  "signature": "BASE64_ED25519_SIGNATURE...",
  "data": {
    "subscription": {
      "id": 10,
      "clientId": 3,
      "status": "active",
      "bindingStatus": "bound",
      "startsAt": "2026-12-01T00:00:00.000Z",
      "expiresAt": "2027-12-31T23:59:59.000Z",
      "lan": { "enabled": true, "maxDevices": 5 },
      "wan": { "enabled": true, "checkIntervalMinutes": 60 }
    },
    "pendingCommandsCount": 0
  }
}
```

#### 1ج. حالات الخطأ والرفض للسيناريو 1
- **دومين أو كود تفعيل خاطئ (`401 Unauthorized`):**
```json
{
  "status": "error",
  "errorCode": "INVALID_CREDENTIALS",
  "message": "Invalid domain or activation code"
}
```
- **محاولة التفعيل من جهاز مختلف عن المربوط مسبقاً (`403 Forbidden`):**
```json
{
  "status": "error",
  "errorCode": "DEVICE_MISMATCH",
  "message": "Device ID does not match the bound subscription"
}
```
- **نقص في الترويسات الإلزامية (`400 Bad Request`):**
```json
{
  "status": "error",
  "errorCode": "VALIDATION_ERROR",
  "message": "X-Domain, X-Activation-Code, and X-Device-Id headers are required"
}
```

---

### السيناريو 2: التحقق الدوري من صلاحية الاشتراك (`WAN Check`)
- **متى يحدث:** عندما يطلب مستخدم أمراً عبر دومين Cloudflare Tunnel، فتتحقق المنظومة المحلية هل الاشتراك ما زال فعالاً للسماح بالطلبات خلال نافذة `checkIntervalMinutes`.
- **مُرسِل الطلب:** المنظومة المحلية (`Perfumes_v2`)
- **مُستقبِل الطلب:** منظومة الاشتراكات السحابية (`POST /api/local/wan-check`)
- **المستفيد من الرد وماذا يفعل به:** **المنظومة المحلية** تتحقق من `signature` و`serverTime`:
  - إذا كان `allowed: true`: تحفظ `validUntil` محلياً وتسمح بطلبات الـ WAN حتى انتهاء `validUntil`، وإذا كان `pendingCommandsCount > 0` تنفذ **السيناريو 3** فوراً.
  - إذا كان `allowed: false`: تمنع طلبات الـ WAN الخارجية (مع استمرار عمل المنظومة محلياً على `LAN`).

#### 2أ. الطلب
- **نقطة النهاية:** `POST /api/local/wan-check`
- **جسم الطلب:** `{}`

#### 2ب. الرد عند السماح (`200 OK`)
```json
{
  "status": "ok",
  "serverTime": "2026-12-16T13:00:00.000Z",
  "nextCheckAt": "2026-12-16T14:00:00.000Z",
  "algorithm": "Ed25519",
  "keyId": "k1",
  "signature": "BASE64_ED25519_SIGNATURE...",
  "data": {
    "allowed": true,
    "reason": "ACTIVE",
    "validUntil": "2026-12-16T14:00:00.000Z",
    "subscription": {
      "id": 10,
      "status": "active",
      "expiresAt": "2027-12-31T23:59:59.000Z",
      "wanEnabled": true,
      "checkIntervalMinutes": 60
    },
    "pendingCommandsCount": 1
  }
}
```

#### 2ج. الرد عند الرفض (`200 OK` — رفض موقّع رقمياً)
```json
{
  "status": "ok",
  "serverTime": "2026-12-16T13:00:00.000Z",
  "nextCheckAt": "2026-12-16T14:00:00.000Z",
  "algorithm": "Ed25519",
  "keyId": "k1",
  "signature": "BASE64_ED25519_SIGNATURE...",
  "data": {
    "allowed": false,
    "reason": "WAN_DISABLED",
    "validUntil": null,
    "subscription": {
      "id": 10,
      "status": "active",
      "expiresAt": "2027-12-31T23:59:59.000Z",
      "wanEnabled": false,
      "checkIntervalMinutes": 60
    },
    "pendingCommandsCount": 0
  }
}
```
*(قيم `reason` الممكنة عند `allowed: false`: `WAN_DISABLED`، `SUBSCRIPTION_EXPIRED`، `SUBSCRIPTION_SUSPENDED`، `CLIENT_SUSPENDED`.)*

#### 2د. حالات الخطأ للسيناريو 2
- `401 INVALID_CREDENTIALS`، `403 DEVICE_MISMATCH`، `400 VALIDATION_ERROR` (بنفس شكل JSON في 1ج).
- عند انقطاع الاتصال بالسحابة (`network error` / `5xx`): تستخدم المنظومة المحلية `validUntil` المخزن مؤقتاً إن كان سارياً، ولا تعطل البيع المحلي على `LAN`.

---

### السيناريو 3: دورة الأوامر عن بُعد (مثال: تمديد الاشتراك من شهر 12 إلى شهر 5 للسنة الجديدة)
- **متى يحدث:** يعدّل المسؤول الاشتراك أو العميل في السحابة (مثلاً تمديد `expiresAt` من `2026-12-31` إلى `2027-05-31`، أو تعديل أجهزة `LAN`، أو تفعيل/إيقاف `WAN`، أو إعادة تفعيل عميل موقوف، أو إرسال `kill_switch`).
- **مُرسِل الأمر:** منظومة الاشتراكات السحابية (تنشئه في `remote_commands` وتسلّمه عند استعلام المحلي)
- **مُستقبِل الأمر:** المنظومة المحلية (`Perfumes_v2`)
- **المستفيد من الرد وماذا يفعل به:** **منظومة الاشتراكات السحابية** تستقبل تأكيد الاستلام (`delivered`) ونتيجة التنفيذ (`executed` / `failed`)، وتحدّث حالة الأمر وتوقيتاته في `remote_commands`، وتوثق في `subscription_logs`.

#### 3أ. جلب الأوامر المعلقة (من السحابة ← إلى المحلي)
- **نقطة النهاية:** `GET /api/local/commands/pending`
- **الرد (`200 OK`):**
```json
{
  "status": "ok",
  "serverTime": "2026-12-16T13:00:02.000Z",
  "nextCheckAt": "2026-12-16T14:00:02.000Z",
  "data": {
    "commands": [
      {
        "commandId": 125,
        "type": "sync_package",
        "status": "pending",
        "createdAt": "2026-12-16T13:00:00.000Z",
        "serverTime": "2026-12-16T13:00:02.000Z",
        "algorithm": "Ed25519",
        "keyId": "k1",
        "payload": {
          "subscriptionId": 10,
          "clientId": 3,
          "status": "active",
          "startsAt": "2026-12-01T00:00:00.000Z",
          "expiresAt": "2027-05-31T23:59:59.000Z",
          "lan": { "enabled": true, "maxDevices": 5 },
          "wan": { "enabled": true, "checkIntervalMinutes": 60 }
        },
        "signature": "BASE64_ED25519_SIGNATURE..."
      },
      {
        "commandId": 126,
        "type": "kill_switch",
        "status": "pending",
        "createdAt": "2026-12-16T13:05:00.000Z",
        "serverTime": "2026-12-16T13:05:02.000Z",
        "algorithm": "Ed25519",
        "keyId": "k1",
        "payload": {
          "subscriptionId": 10,
          "clientId": 3,
          "reason": "Administrative suspension",
          "issuedAt": "2026-12-16T13:05:00.000Z"
        },
        "signature": "BASE64_ED25519_SIGNATURE..."
      }
    ]
  }
}
```
*(تُرجع `"commands": []` عند عدم وجود أوامر. أخطاء المصادقة تُرجع `401` أو `403`.)*

#### 3ب. تأكيد استلام الأمر (من المحلي ← إلى السحابة: `pending` → `delivered`)
- **المُرسِل:** المنظومة المحلية | **المُستقبِل والمستفيد:** منظومة الاشتراكات السحابية
- **نقطة النهاية:** `POST /api/local/commands/:commandId/delivered`
- **جسم الطلب:** `{ "receivedAt": "2026-12-16T13:00:03.000Z" }`
- **الرد (`200 OK`):**
```json
{
  "status": "ok",
  "serverTime": "2026-12-16T13:00:03.000Z",
  "data": {
    "commandId": 125,
    "status": "delivered",
    "deliveredAt": "2026-12-16T13:00:03.000Z"
  }
}
```
- **الخطأ:** `404 COMMAND_NOT_FOUND` إذا لم يوجد `commandId` أو كان يخص اشتراكاً آخر.

#### 3ج. إرسال نتيجة تنفيذ الأمر (من المحلي ← إلى السحابة: `delivered` → `executed` | `failed`)
- **المُرسِل:** المنظومة المحلية | **المُستقبِل والمستفيد:** منظومة الاشتراكات السحابية
- **نقطة النهاية:** `POST /api/local/commands/:commandId/executed`
- **جسم الطلب عند النجاح:**
```json
{
  "status": "executed",
  "executedAt": "2026-12-16T13:00:05.000Z",
  "result": {
    "success": true,
    "message": "Subscription expiration updated to 2027-05-31 locally"
  }
}
```
- **جسم الطلب عند الفشل:**
```json
{
  "status": "failed",
  "executedAt": "2026-12-16T13:00:05.000Z",
  "result": {
    "success": false,
    "errorCode": "LOCAL_STORAGE_WRITE_FAILED",
    "message": "Failed to persist updated subscription expiration"
  }
}
```
- **الرد (`200 OK`):**
```json
{
  "status": "ok",
  "serverTime": "2026-12-16T13:00:05.000Z",
  "data": {
    "commandId": 125,
    "status": "executed",
    "executedAt": "2026-12-16T13:00:05.000Z"
  }
}
```
- **أخطاء 3ج:** `400 VALIDATION_ERROR`، `404 COMMAND_NOT_FOUND`، `409 COMMAND_ALREADY_FINALIZED`.

---

## 3. المصادقة وربط الجهاز والتدوير الآمن لبيانات الاعتماد

### 3.1 ترويسات المصادقة
يجب أن يتضمن كل طلب إلى `/api/local/*` الترويسات: `X-Domain`، و`X-Activation-Code`، و`X-Device-Id` (ويُمنع تمريرها في `Query Strings`).

### 3.2 قواعد التحقق والربط على الخادم
1. البحث عن `Subscription` عبر `domain` و`activationCode` معاً؛ عند عدم التطابق يُسجل `api.local.auth_rejected` (`status: 'rejected'` مع تقنيع `activationCode` في `metadata`) ويُرجع `401 INVALID_CREDENTIALS`.
2. عند `client.status === 'suspended'`، تستمر المصادقة لكي يعيد `wan-check` قيمة `allowed: false` (`CLIENT_SUSPENDED`) وتُسلَّم أوامر `kill_switch` / `sync_package`.
3. فحص `deviceId`:
   - `subscription.deviceId === null` (`unbound`): ربط `deviceId = X-Device-Id`، تعيين `bindingStatus = 'bound'`، وتسجيل `subscription.device_bound`.
   - `subscription.deviceId === X-Device-Id`: تطابق صحيح؛ تحديث `lastVerifiedAt = now()`.
   - `subscription.deviceId !== X-Device-Id`: رفض برمز `403 DEVICE_MISMATCH`، وتسجيل `api.local.device_mismatch` (`status: 'rejected'`)، وعدم إرجاع أي بيانات أو أوامر.

### 3.3 التدوير الآمن لبيانات الاعتماد (`domain` أو `activationCode`)
نظراً لأن جدول `subscriptions` يحتوي حالياً على عمود واحد لكل من `domain` و`activation_code` (`@unique`)، فإن استبدالهما يوقف صلاحية البيانات القديمة فوراً:
- **السلوك وفق المخطط الحالي (إعادة التفعيل اليدوية):**
  1. تعديل `domain` أو `activationCode` في السحابة يعيد `bindingStatus = 'unbound'` (ويُفرغ `deviceId = null` عند تغيير `activationCode`) ويسجل `subscription.credentials_rotated` في `subscription_logs`.
  2. يُدخل الفني/المسؤول البيانات الجديدة في المنظومة المحلية ويضغط زر **التفعيل / المزامنة** (`POST /api/local/subscription/sync`) لإعادة ربط `deviceId` بسلاسة.
- **التدوير التلقائي دون تدخل يدوي (محدودية موثقة في المخطط الحالي):**
  - لا يدعم المخطط الحالي تدوير بيانات الاعتماد عن بُعد مع فترة سماح للبيانات القديمة؛ لأن `subscriptions` لا يحتوي على أعمدة `previous_domain` / `previous_activation_code` / `rotation_grace_until`. إذا لزم التدوير التلقائي مستقبلاً، يتطلب ذلك اعتماد migration مستقل لإضافتها.

---

## 4. أنواع الأوامر، الترتيب، وإعادة تفعيل العميل

### 4.1 `sync_package` مقابل `kill_switch`
- **`sync_package`:** يحمل **الصورة الكاملة** للإعدادات (`subscriptionId`، `clientId`، `status`، `startsAt`، `expiresAt`، `lan`، `wan`). تعطيل `lan.enabled` أو `wan.enabled` بشكل مستقل يتم عبر `sync_package`.
- **`kill_switch`:** يعطّل **الاشتراك المحلي بالكامل** فوراً (عند تعليق العميل أو الاشتراك أو الإيقاف الطارئ).

### 4.2 قواعد ترتيب الأوامر والتفاعل بينها
1. **الترتيب التصاعدي الصارم:** يُرجع `GET /api/local/commands/pending` الأوامر مرتبة بـ `id ASC` (`commandId` متزايد)، ويجب على المنظومة المحلية معالجتها بهذا الترتيب نفسه.
2. **تعدد أوامر `sync_package` المعلقة:**
   - **إزالة التكرار في السحابة:** عند إنشاء أمر `sync_package` جديد مع وجود أمر `sync_package` سابق لنفس الاشتراك ما زال `pending` ولم يُرسل بعد (`sentAt === null`)، تحدّث السحابة `payload` الأمر غير المُرسل (أو تستبدله) لتفادي تكديس إعدادات قديمة.
   - **الحماية الرتيبة محلياً:** تحفظ المنظومة المحلية `lastAppliedConfigCommandId`؛ وأي أمر `sync_package` يحمل `commandId < lastAppliedConfigCommandId` يُتجاهل (ويُؤكد كـ `executed`) حتى لا تطغى إعدادات قديمة على أحدث إعدادات.
3. **التفاعل بين `sync_package` و`kill_switch`:**
   - تُطبق الأوامر حسب ترتيب `commandId`: إذا كان `kill_switch` أحدث (`commandId` أكبر) يوقف الاشتراك المحلي، وإذا صدر بعده `sync_package` بحالة `active` (عند إعادة التفعيل) يعيد تشغيل الاشتراك بالإعدادات المعتمدة.

### 4.3 إعادة تفعيل العميل والاشتراك
- عند إعادة تفعيل عميل موقوف (`clients.status`: `'suspended' → 'active'`):
  - إذا كان للعميل اشتراك وكانت `subscriptions.status === 'active'`، **يجب** أن تنشئ السحابة تلقائياً أمر `sync_package` بصورة الإعدادات النشطة الكاملة (`status: 'active'`، `lan`، `wan`، `startsAt`، `expiresAt`).
  - إذا كانت `subscriptions.status` ما زالت `'suspended'` أو `'expired'`، فإعادة تفعيل العميل وحدها لا تفعّل الاشتراك (`sync_package` يعكس `subscriptions.status`).
- عند إعادة تفعيل اشتراك موقوف (`subscriptions.status`: `'suspended' → 'active'`) لعميل نشط، تنشئ السحابة تلقائياً أمر `sync_package` بحالة `active`.

---

## 5. مواصفة التوقيع الرقمي

### 5.1 الخوارزمية وتغطية الحقول
- **الخوارزمية:** `Ed25519` (توقيع بحجم 64 بايت بصيغة Base64).
- **تغطية `algorithm` و`keyId`:** يتم تضمين كلٍ من `algorithm` (`"Ed25519"`) و`keyId` (مثل `"k1"`) **داخل الكائن القياسي الموقّع** لمنع هجمات تبديل الخوارزمية أو المفتاح.

### 5.2 الصيغة القياسية الدقيقة للتسلسل (RFC 8785 — JCS)
يجب على كلٍ من السحابة والمنظومة المحلية استخدام معيار **RFC 8785 (JSON Canonicalization Scheme — JCS)** لإنتاج بايتات UTF-8 متطابقة تماماً عبر مختلف البيئات:
1. **الترميز:** نص JSON مضغوط بترميز UTF-8 (بدون مسافات أو أسطر إضافية) وفق RFC 8785.
2. **ترتيب المفاتيح:** ترتيب مفاتيح كل كائن أبجدياً على جميع المستويات المتداخلة (وفق ترتيب وحدات UTF-16 في RFC 8785)، مع الحفاظ على ترتيب عناصر المصفوفات.
3. **معالجة `null` و`undefined`:** الحقول ذات القيمة `null` تُكتب صراحةً (`"expiresAt":null`)، والحقول `undefined` تُحذف قبل التحويل القياسي.
4. **التواريخ والأرقام:** صيغة UTC ISO-8601 بدقة الميلي ثانية (`YYYY-MM-DDTHH:mm:ss.sssZ`) للتواريخ، وتسلسل أرقام RFC 8785 / ES6 للأرقام المحدودة.

### 5.3 الردود الموقّعة وغير الموقّعة
- **موقّعة من السحابة:**
  - `POST /api/local/subscription/sync` (`200 OK`): توقيع `{ algorithm, data, endpoint: "/api/local/subscription/sync", keyId, nextCheckAt, serverTime }`.
  - `POST /api/local/wan-check` (`200 OK` للسماح والرفض): توقيع `{ algorithm, data, endpoint: "/api/local/wan-check", keyId, nextCheckAt, serverTime }`.
  - كل أمر في `GET /api/local/commands/pending`: توقيع `{ algorithm, commandId, createdAt, keyId, payload, serverTime, subscriptionId, type }`.
- **غير موقّعة:** ردود `POST /delivered` و`POST /executed` وردود الأخطاء `4xx`/`5xx` (مؤمّنة عبر HTTPS والترويسات). يجب على المنظومة المحلية رفض وتجاهل أي `sync` أو `wan-check` أو أمر يفشل التحقق من توقيعه.

### 5.4 تدوير المفاتيح وحماية الساعة ومنع إعادة التشغيل
- **تدوير المفاتيح على مرحلتين:** تحتفظ المنظومة المحلية بخريطة `keyId -> publicKey` (مثل `k1`، `k2`). يُمنع أن تحوّل السحابة التوقيع الفعلي إلى `k2` قبل أن تثق المنظومة المحلية بـ `k2` مسبقاً — إما عبر (أ) توزيع `k2` في تحديث مسبق للمنظومة المحلية قبل التحويل في السحابة، أو (ب) تسليم `k2` موقّعاً بالمفتاح الحالي الموثوق `k1`. خلال فترة الانتقال يظل كل من `k1` و`k2` صالحين محلياً.
- **حماية الساعة وإعادة التشغيل:**
  - تحفظ المنظومة المحلية `lastTrustedServerTime = max(lastTrustedServerTime, serverTime)`، كما تحفظ `lastAppliedConfigTimestamp` (وهو `serverTime` الموقّع من السحابة لآخر إعدادات طُبّقت سواء من `/subscription/sync` أو من أمر `sync_package` / `kill_switch`).
  - تُرفض أي استجابة فيها `serverTime < lastTrustedServerTime - 60s` (هامش `60s` لاستيعاب تفاوت الشبكة البسيط)، وتُكتشف محاولة إرجاع ساعة النظام إذا كان `localNow < lastTrustedServerTime`.
  - **قاعدة حداثة استجابة المزامنة (`/subscription/sync`):** لا تُطبَّق استجابة `/subscription/sync` إلا إذا كان `response.serverTime >= lastAppliedConfigTimestamp`؛ وأي استجابة مزامنة قديمة أو مُعاد إرسالها (`response.serverTime < lastAppliedConfigTimestamp`) يجب تجاهلها حتى لا تطغى أبداً على إعدادات محلية أحدث (مع الحفاظ على استمرار العمل المحلي دون اتصال). وعند قبولها يُحدَّث `lastAppliedConfigTimestamp = response.serverTime`.
  - لا يمكن لإعادة إرسال استجابة ضمن هامش `60s` إحداث أثر مكرر؛ لأن (1) الأوامر محمية بمنع التكرار عبر `commandId` في `executed_commands` و`lastAppliedConfigCommandId`، و(2) استجابات `sync` و`wan-check` مرتبطة باتصال HTTPS المباشر ومقيدة بـ `lastAppliedConfigTimestamp`.

---

## 6. موثوقية تنفيذ الأوامر والتخزين المحلي الدائم

### 6.1 تسلسل التنفيذ الدقيق (المنظومة المحلية)
1. **التحقق:** فحص `signature` (وفق RFC 8785 JCS + `Ed25519`) و`serverTime` قبل أي تعديل محلي.
2. **منع التكرار والاستئناف (المفتاح الأساسي `commandId`):** فحص السجل المحلي الدائم (`executed_commands` المفهرس بـ `commandId` فريد):
   - إذا كانت `localStatus` هي `executed` أو `failed`: **تُمنع إعادة التنفيذ نهائياً**، ويُعاد إرسال `POST /delivered` (عند اللزوم) و`POST /executed` بالنتيجة المحفوظة.
   - إذا كانت `localStatus` هي `queued` أو `processing`: **لا يُنشأ سجل ثانٍ**، بل يُستكمل التنفيذ من السجل الموجود نفسه.
3. **الحفظ الدائم قبل التنفيذ:** إدراج `{ commandId, type, payload, localStatus: 'queued', syncedToCloud: false }` في التخزين المحلي الدائم (بصيغة متكررة الآمان `INSERT OR IGNORE` / `upsert` حسب `commandId`).
4. **تأكيد الاستلام:** إرسال `POST /api/local/commands/:commandId/delivered` (إذا فشل الطلب مؤقتاً، يظل الأمر محفوظاً محلياً للمتابعة).
5. **التنفيذ الذري (معاملات منفصلة للنجاح والفشل):**
   - **عند النجاح:** داخل معاملة قاعدة بيانات محلية واحدة، يُطبَّق `sync_package` أو `kill_switch` مع تحديث `localStatus = 'executed'` و`result` و`lastAppliedConfigCommandId` (لأمر `sync_package`).
   - **عند الفشل:** تُلغى معاملة تغيير الإعدادات بالكامل (`Rollback`) لئلا تبقى حالة جزئية، ثم في **معاملة محلية مستقلة** يُحفظ `localStatus = 'failed'` و`result` (`syncedToCloud: false`).
6. **تأكيد التنفيذ:** إرسال `POST /api/local/commands/:commandId/executed`؛ وعند استلام `200 OK` يُضبط `syncedToCloud = true`.

### 6.2 التعافي من الأعطال والأوامر العالقة في `delivered`
- **عطل قبل الخطوة 3:** يبقى الأمر `pending` في السحابة ويُجلب في الاستعلام التالي.
- **عطل بعد الخطوة 3 وقبل 5:** عند بدء التشغيل تنفذ المنظومة المحلية جميع الأوامر ذات `localStatus === 'queued'`.
- **عطل بعد الخطوة 5 وقبل 6:** عند بدء التشغيل تعيد المنظومة المحلية إرسال `POST /executed` لكل سجل `syncedToCloud === false`.
- **الأوامر العالقة في `delivered` على السحابة:** يعيد `GET /api/local/commands/pending` الأوامر ذات `status IN ('pending', 'delivered')`، فتُعاد للعرض على المنظومة المحلية التي تلتقطها في الخطوة 2 دون إعادة تنفيذ وتعيد إرسال `POST /executed`.

---

## 7. الربط مع قاعدة البيانات (`remote_commands` و`subscription_logs`)

### 7.1 قواعد تحديث التوقيتات في `remote_commands`
| الحقل | متى يُعيَّن | قاعدة التحديث |
| :--- | :--- | :--- |
| `createdAt` | عند إنشاء الأمر | ثابت لا يتغير |
| `sentAt` | عند أول استعلام `GET /pending` يُرجع هذا الأمر | يُعيَّن مرة واحدة (`sentAt ?? now()`) ولا يُستبدل |
| `deliveredAt` | عند `POST /delivered` (`pending → delivered`) | يُعيَّن مرة واحدة (`deliveredAt ?? now()`)، ويُملأ أيضاً عند `POST /executed` المباشر من `pending` |
| `executedAt` | عند `POST /executed` (`→ executed \| failed`) | يُعيَّن مرة واحدة عند الإغلاق النهائي |
| `errorMessage` | عندما `status === 'failed'` | يحفظ `[errorCode] message` |

### 7.2 قيم `eventType` وهيكل `metadata` في `subscription_logs`
| `eventType` | `status` | `remoteCommandId` | هيكل `metadata` (JSON) |
| :--- | :--- | :---: | :--- |
| `api.local.sync` | `success` | `null` | `{ "domain", "deviceId", "bindingChanged": boolean }` |
| `api.local.wan_check` | `success` \| `rejected` | `null` | `{ "allowed": boolean, "reason", "domain", "deviceId" }` |
| `api.local.auth_rejected` | `rejected` | `null` | `{ "domain", "activationCodeMasked", "deviceId", "reason" }` |
| `api.local.device_mismatch` | `rejected` | `null` | `{ "domain", "expectedDeviceId", "receivedDeviceId" }` |
| `subscription.device_bound` | `success` | `null` | `{ "domain", "deviceId" }` |
| `subscription.credentials_rotated` | `success` | `null` | `{ "oldDomain", "newDomain", "activationCodeChanged": boolean }` |
| `command.created` | `success` | `id` | `{ "commandType", "trigger" }` |
| `command.delivered` | `success` | `id` | `{ "receivedAt" }` |
| `command.executed` | `success` | `id` | `{ "executedAt", "result": { "success": true, "message" } }` |
| `command.failed` | `failed` | `id` | `{ "executedAt", "result": { "success": false, "errorCode", "message" } }` |

**الخلاصة:** الجدولان الحاليان `remote_commands` و`subscription_logs` يدعمان دورة الحياة كاملة دون الحاجة لتعديل المخطط.

---

## 8. الاستعلام وإعادة المحاولة وأكواد الأخطاء

- **حد الدفعة والترتيب:** يعيد `GET /api/local/commands/pending` حتى `20` أمراً (`status IN ('pending', 'delivered')`) مرتبة بـ `id ASC`؛ وإذا عاد `20` أمراً تستطيع المنظومة الاستعلام مجدداً فوراً.
- **المهل والتأخير:** مهلة الطلب `10s`؛ أخطاء الشبكة و`5xx` تعيد المحاولة بتأخير تصاعدي (`15s`، `30s`، `60s` حتى `checkIntervalMinutes`) دون تحويل الأمر إلى `failed`.
- **التعافي بعد إعادة التشغيل أو الانقطاع الطويل:** عند بدء التشغيل ترسل المنظومة أي تأكيدات `POST /executed` غير مزامنة، وتنفذ المعلق محلياً، وتستعلم فوراً من `POST /wan-check` / `GET /commands/pending`.

| رمز HTTP | `errorCode` | السبب |
| :---: | :--- | :--- |
| `400` | `VALIDATION_ERROR` | نقص الترويسات، جسم غير صالح، أو غياب `result.message` عند الفشل |
| `401` | `INVALID_CREDENTIALS` | خطأ في `X-Domain` أو `X-Activation-Code` |
| `403` | `DEVICE_MISMATCH` | `X-Device-Id` لا يطابق `subscriptions.device_id` المربوط |
| `404` | `COMMAND_NOT_FOUND` | الأمر غير موجود أو يتبع اشتراكاً آخر |
| `409` | `COMMAND_ALREADY_FINALIZED` | حالة نهائية متعارضة لأمر مغلق مسبقاً |
| `500` | `INTERNAL_SERVER_ERROR` | خطأ خادم غير متوقع (دون كشف تفاصيل القاعدة) |

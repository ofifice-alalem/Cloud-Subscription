# مواصفة بروتوكول التواصل والأوامر عن بُعد (Cloud ↔ Local)

> **الحالة:** مواصفة البروتوكول الرسمية (بانتظار التنفيذ)  
> **النطاق:** منظومة الاشتراكات السحابية ↔ المنظومة المحلية (`Perfumes_v2`)  
> **النقل:** HTTPS (`TLS 1.2+`) عبر الاستعلام الدوري (`Pull-Based Requests`)  
> **التوافق مع قاعدة البيانات:** جداول `subscriptions` و`packages` و`remote_commands` و`subscription_logs` في `backend/prisma/schema.prisma`

---

## 1. نظرة عامة على المعمارية

### 1.1 نموذج التواصل
نظراً لأن المنظومة السحابية تعمل على استضافة مشتركة (`Libyan Spider / Rodan`) ولأن المحلات قد تتعرض لانقطاعات مؤقتة في الإنترنت، **يعتمد التواصل بين السحابة والمحلي على طلبات HTTPS من الطرف المحلي**:

1. **الطرف السحابي (المرجع المعتمد):**
   - يحفظ بيانات العملاء والباقات والاشتراكات والأوامر والسجلات في MariaDB.
   - يُنشئ تلقائياً أوامر `sync_package` أو `kill_switch` في `remote_commands` عند حدوث تعديلات مؤثرة على الاشتراك، أو عند إصدار أمر يدوي من الإدارة.
   - يوقّع كل استجابة مزامنة، وكل استجابة فحص WAN، وكل أمر صادر رقمياً باستخدام **المفتاح الخاص (`Private Key`)** السحابي.
2. **الطرف المحلي (`Perfumes_v2`):**
   - يتصل عند التفعيل الأول (ضغط زر التفعيل/المزامنة) لسحب إعدادات الاشتراك والباقة.
   - يتحقق دورياً من صلاحية الـ WAN عند قدوم طلبات خارجية عبر دومين Cloudflare Tunnel.
   - يستعلم عن الأوامر المعلقة، ويتحقق من التوقيع عبر **المفتاح العام (`Public Key`)** المدمج محلياً، وينفذ الأوامر، ثم يرسل تأكيد الاستلام (`delivered`) ونتيجة التنفيذ (`executed` / `failed`).
   - يستمر في تشغيل عمليات البيع المحلية بصورة طبيعية إذا تعذر الوصول إلى السحابة مؤقتاً (`01-system-architecture.md`، `04-packages-and-subscriptions.md`).

---

## 2. المرجع السريع: السيناريوهات الثلاثة والأشكال النهائية للطلبات والردود

> **اختصار للمطور:** يحدّد كل سيناريو أدناه صراحةً: **من المُرسِل**، **من المُستقبِل**، **من المستفيد من الرد وماذا يفعل به**، وشكل الطلب/الرد الصحيح، **وجميع حالات الخطأ والرفض** الخاصة بذلك السيناريو؛ بحيث يمكن بناء أي طرف مباشرة من هذا القسم.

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
- **المستفيد من الرد وماذا يفعل به:** **المنظومة المحلية** تتحقق من `signature` و`serverTime`، ثم تحفظ إعدادات `lan` و`wan` و`status` و`expiresAt` و`nextCheckAt` محلياً. *(وتقوم السحابة أيضاً بربط `deviceId` إذا كان `unbound`.)*

#### 1أ. الطلب
- **نقطة النهاية:** `POST /api/local/subscription/sync`
- **جسم الطلب:** `{}` *(كائن فارغ؛ الهوية تُرسل في الترويسات)*

#### 1ب. الرد الصحيح (`200 OK`)
```json
{
  "status": "ok",
  "serverTime": "2026-12-16T13:00:00.000Z",
  "nextCheckAt": "2026-12-16T14:00:00.000Z",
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
*(جميع قيم `reason` الممكنة عند `allowed: false`: `WAN_DISABLED`، `SUBSCRIPTION_EXPIRED`، `SUBSCRIPTION_SUSPENDED`، `CLIENT_SUSPENDED`.)*

#### 2د. حالات الخطأ للسيناريو 2
- `401 INVALID_CREDENTIALS`، `403 DEVICE_MISMATCH`، `400 VALIDATION_ERROR` (بنفس شكل JSON في 1ج).
- عند انقطاع الاتصال بالسحابة (`network error` / `5xx`): تستخدم المنظومة المحلية `validUntil` المخزن مؤقتاً إن كان سارياً، ولا تعطل البيع المحلي على `LAN`.

---

### السيناريو 3: دورة الأوامر عن بُعد (مثال: تمديد الاشتراك من شهر 12 إلى شهر 5 للسنة الجديدة)
- **متى يحدث:** يعدّل المسؤول الاشتراك في السحابة (مثلاً تمديد `expiresAt` من `2026-12-31` إلى `2027-05-31`، أو تعديل أجهزة `LAN`، أو تفعيل/إيقاف `WAN`، أو إرسال `kill_switch`). قد يكون الجهاز المحلي غير متصل وقت التعديل، فيبقى الأمر `pending` حتى يستعلم المحلي.
- **مُرسِل الأمر:** منظومة الاشتراكات السحابية (تنشئه في `remote_commands` وتسلّمه عند استعلام المحلي)
- **مُستقبِل الأمر:** المنظومة المحلية (`Perfumes_v2`)
- **المستفيد من الرد وماذا يفعل به:** **منظومة الاشتراكات السحابية** تستقبل تأكيد الاستلام (`delivered`) ونتيجة التنفيذ (`executed` أو `failed`) من المنظومة المحلية، وتحدّث حالة الأمر والتوقيتات في `remote_commands`، وتوثق النتيجة في `subscription_logs` لعرضها للمسؤول.

#### 3أ. جلب الأوامر المعلقة (من السحابة ← إلى المحلي)
- **نقطة النهاية:** `GET /api/local/commands/pending`
- **الرد (`200 OK` — مثال تمديد الانتهاء من شهر 12 إلى شهر 5 + مثال `kill_switch`):**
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
*(عند عدم وجود أوامر معلقة، يُرجع `"commands": []`. وعند خطأ المصادقة يُرجع `401` أو `403`.)*

#### 3ب. تأكيد استلام الأمر (من المحلي ← إلى السحابة: `pending` → `delivered`)
- **المُرسِل:** المنظومة المحلية | **المُستقبِل والمستفيد:** منظومة الاشتراكات السحابية
- **نقطة النهاية:** `POST /api/local/commands/:commandId/delivered`
- **جسم الطلب:**
```json
{
  "receivedAt": "2026-12-16T13:00:03.000Z"
}
```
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
- **الرد الصحيح (`200 OK`):**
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
- **حالات الخطأ لـ 3ج:**
  - `400 VALIDATION_ERROR`: قيمة `status` ليست `executed`/`failed`، أو تعارض `result.success` مع `status`، أو غياب `result.message` عند الفشل.
  - `404 COMMAND_NOT_FOUND`: الأمر غير موجود أو يتبع اشتراكاً آخر.
  - `409 COMMAND_ALREADY_FINALIZED`: إرسال حالة نهائية متعارضة لأمر أُغلق مسبقاً.

---

## 3. قواعد المصادقة وربط الجهاز

### 3.1 ترويسات المصادقة
يجب إرسال الترويسات التالية في كل طلب إلى `/api/local/*`:

| الترويسة | إلزامية | الوصف |
| :--- | :---: | :--- |
| `X-Domain` | نعم | الدومين المخصص للعميل (`subscriptions.domain`) |
| `X-Activation-Code` | نعم | كود التفعيل المبني على معرّف الجهاز (`subscriptions.activation_code`) |
| `X-Device-Id` | نعم | معرّف الجهاز/التركيب المحلي (`subscriptions.device_id`) |
| `Content-Type` | عند `POST` | `application/json` |

> **قاعدة أمان:** يُمنع تمرير `activationCode` أو `deviceId` في `Query Strings`.

### 3.2 التحقق والربط على الخادم
1. البحث عن `Subscription` عبر `domain` و`activationCode` معاً؛ عند عدم التطابق يُسجل الرفض في `subscription_logs` ويُرجع `401 Unauthorized` (`INVALID_CREDENTIALS`).
2. عند تعليق العميل (`clients.status === 'suspended'`)، تستمر المصادقة لكي يعيد `wan-check` قيمة `allowed: false` (`CLIENT_SUSPENDED`) وتُسلَّم أوامر `kill_switch` / `sync_package`.
3. فحص `deviceId`:
   - إذا كان `null` (`unbound`): يُربط بأول طلب مصادق (`bindingStatus = 'bound'`) ويُسجل في `subscription_logs`.
   - إذا طابق `X-Device-Id`: يُحدّث `lastVerifiedAt = now()`.
   - إذا اختلف: يُرفض برمز `403 Forbidden` (`DEVICE_MISMATCH`) ويُسجل في `subscription_logs` دون إرجاع أي بيانات أو أوامر.

### 3.3 التدوير الآمن لبيانات الاعتماد (`domain` أو `activationCode`)
- عند تغيير `domain` أو `activationCode` في السحابة، يجب إعادة `bindingStatus = 'unbound'` (وتفريغ `deviceId = null` عند تغيير `activationCode`) ليعاد الربط عند استخدام البيانات الجديدة محلياً.

---

## 4. أنواع الأوامر ومسؤولياتها

### 4.1 `sync_package`
يزامن **الصورة الكاملة** لإعدادات الاشتراك والخدمات (دون فروقات جزئية):
- `lan.enabled` و`lan.maxDevices` (الأجهزة الإضافية دون `localhost`).
- `wan.enabled` و`wan.checkIntervalMinutes`.
- `status` (`'active' | 'expired' | 'suspended'`)، `startsAt`، `expiresAt` (`null` مسموح لـ LAN فقط).

### 4.2 `kill_switch`
يعطّل **الاشتراك المحلي بالكامل** فوراً (يُستخدم عند تعليق العميل أو الاشتراك)، ويختلف جذرياً عن إيقاف `lan.enabled` أو `wan.enabled` بشكل مستقل عبر `sync_package`.

---

## 5. التوقيع الرقمي ومنع إعادة التشغيل (Anti-Replay)

### 5.1 التوقيع غير المتماثل (`Ed25519`)
- **الخوارزمية:** `Ed25519` (توقيع Base64 بحجم 64 بايت).
- **المفتاح الخاص:** حصري في بيئة السحابة خارج Git ولا يظهر في الردود أو السجلات.
- **المفتاح العام:** مدمج في المنظومة المحلية مع `keyId` (مثل `"k1"`) لدعم تدوير المفاتيح.

### 5.2 الصيغة القياسية الموقّعة (Canonical Signed Payloads)
- **لاستجابات `POST /api/local/subscription/sync` و`POST /api/local/wan-check`:**
```json
{
  "endpoint": "/api/local/wan-check",
  "serverTime": "2026-12-16T13:00:00.000Z",
  "nextCheckAt": "2026-12-16T14:00:00.000Z",
  "data": { ... }
}
```
- **لكل أمر داخل `GET /api/local/commands/pending`:**
```json
{
  "commandId": 125,
  "type": "sync_package",
  "subscriptionId": 10,
  "createdAt": "2026-12-16T13:00:00.000Z",
  "serverTime": "2026-12-16T13:00:02.000Z",
  "payload": { ... }
}
```
- **قاعدة الرفض الإلزامية (`06-security-and-signatures.md`):** أي استجابة أو أمر يفشل التحقق من توقيعه يجب رفضه وتجاهله فوراً.

### 5.3 وقت الخادم وحماية الساعة ومنع التكرار
- تحتوي كل استجابة على `serverTime`؛ وتحفظ المنظومة المحلية `lastTrustedServerTime` لرفض أي `serverTime` أقدم من `lastTrustedServerTime - 60s` واكتشاف إرجاع ساعة الجهاز.
- تعتمد الأوامر على `commandId` متزايد + انتقالات الحالة على الخادم + سجل `executedCommandIds` محلياً.

---

## 6. دورة حياة الأمر والتكرارية وإعادة المحاولة

```
               (poll)             (POST /delivered)            (POST /executed)
[إنشاء] ──► pending ──────────────────────────────────► delivered ──────────────► executed
               │                                           │
               └────────────(تأكيد تنفيذ مباشر)────────────┴──────────────────────► failed
```

- **Idempotency:** تكرار `POST /delivered` يرجع `200 OK` دون تعديل؛ وتكرار `POST /executed` بنفس الحالة النهائية يرجع `200 OK`، بينما تضارب الحالة النهائية يرجع `409 Conflict` (`COMMAND_ALREADY_FINALIZED`).
- **المهل وإعادة المحاولة:** مهلة الطلب `10s`؛ أخطاء الشبكة المؤقتة لا تحول الأمر إلى `failed`، وتعيد المنظومة المحاولة بتأخير تصاعدي دون إيقاف عمليات البيع المحلية.

---

## 7. مصفوفة ارتباط تعديلات الاشتراك بالأوامر

| العملية في السحابة | هل تُنشئ أمراً؟ | نوع الأمر | ملاحظات |
| :--- | :---: | :--- | :--- |
| تعديل بيانات العميل (`name`، `phone`، `email`، `notes`) | **لا** | — | بيانات إدارية فقط |
| تعليق العميل (`clients.status = 'suspended'`) | **نعم** | `kill_switch` | إيقاف الاشتراك المحلي |
| إنشاء اشتراك (`POST /subscription`) | **اختياري** | `sync_package` | زر المزامنة الأولية (`السيناريو 1`) يسحب الإعدادات أيضاً |
| تعديل `lanEnabled` أو `maxLanDevices` | **نعم** | `sync_package` | صورة إعدادات كاملة |
| تعديل `wanEnabled` أو `checkIntervalMinutes` | **نعم** | `sync_package` | صورة إعدادات كاملة |
| تعديل `expiresAt` أو `startsAt` | **نعم** | `sync_package` | صورة إعدادات كاملة |
| تعليق الاشتراك (`status = 'suspended'`) | **نعم** | `kill_switch` | إيقاف الاشتراك المحلي بالكامل |
| إعادة تفعيل الاشتراك (`status = 'active'`) | **نعم** | `sync_package` | استعادة الإعدادات النشطة الكاملة |
| انتهاء الاشتراك (`status = 'expired'`) | **نعم** | `sync_package` | إرسال `status: 'expired'` |
| تغيير `domain` أو `activationCode` | **لا** *(يعيد تصفير الربط)* | — | يُعيد `bindingStatus = 'unbound'` (و`deviceId = null` عند تغيير الكود) |
| أمر إداري يدوي: مزامنة فورية / إيقاف | **نعم** | `sync_package` / `kill_switch` | يُوثق في `subscription_logs` |

---

## 8. أكواد الأخطاء القياسية

| رمز HTTP | `errorCode` | السبب |
| :---: | :--- | :--- |
| `400` | `VALIDATION_ERROR` | جسم طلب غير صالح أو غياب `result.message` عند الفشل أو `commandId` غير صالح |
| `401` | `INVALID_CREDENTIALS` | غياب أو عدم تطابق `X-Domain` / `X-Activation-Code` |
| `403` | `DEVICE_MISMATCH` | `X-Device-Id` لا يطابق `subscriptions.device_id` المربوط |
| `404` | `COMMAND_NOT_FOUND` | الأمر غير موجود أو يتبع اشتراكاً آخر |
| `409` | `COMMAND_ALREADY_FINALIZED` | إرسال حالة نهائية متعارضة لأمر أُغلق مسبقاً |
| `500` | `INTERNAL_SERVER_ERROR` | خطأ خادم غير متوقع |

---

## 9. التوافق مع قاعدة البيانات الحالية

الجدولان `remote_commands` و`subscription_logs` في [schema.prisma](file:///home/taqniya/Desktop/Cloud-Subscription/backend/prisma/schema.prisma) يدعمان السيناريوهات الثلاثة **دون أي تعديلات إلزامية على المخطط**؛ فقط كملاحظة اختيارية مستقبلية يمكن إضافة `resultMessage` على `remote_commands` إذا احتاجت واجهة الإدارة عرضه دون قراءة `subscription_logs`.

---

## 10. متطلبات التنفيذ في المنظومة المحلية (`Perfumes_v2`)

1. تضمين المفتاح العام `Ed25519` (`keyId`) في المنظومة المحلية.
2. إرسال الترويسات `X-Domain` و`X-Activation-Code` و`X-Device-Id` فوق HTTPS في كل طلب `/api/local/*`.
3. تنفيذ **السيناريو 1** (`POST /api/local/subscription/sync`) في زر التفعيل/المزامنة الأولية، والتحقق من `signature` وحفظ الإعدادات و`lastTrustedServerTime`.
4. تنفيذ **السيناريو 2** (`POST /api/local/wan-check`) لطلبات الدومين الخارجية، وحفظ `validUntil` عند `allowed: true`، وسحب الأوامر فوراً إذا كان `pendingCommandsCount > 0`.
5. تنفيذ **السيناريو 3** (`GET /api/local/commands/pending`، `POST .../delivered`، `POST .../executed`) مع `executedCommandIds` لمنع التكرار ومهلة `10s`.
6. عدم إيقاف عمليات البيع المحلية أبداً عند تعذر الوصول إلى السحابة.

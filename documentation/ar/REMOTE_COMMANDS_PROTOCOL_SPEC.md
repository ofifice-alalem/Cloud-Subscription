# مواصفة بروتوكول التواصل للأوامر عن بُعد (Cloud ↔ Local)

> **الحالة:** مواصفة البروتوكول الرسمية (بانتظار التنفيذ)  
> **النطاق:** منظومة الاشتراكات السحابية ↔ المنظومة المحلية (`Perfumes_v2`)  
> **النقل:** HTTPS (`TLS 1.2+`) عبر الاستعلام الدوري (`Pull-Based Polling`)  
> **التوافق مع قاعدة البيانات:** جدولا `remote_commands` و`subscription_logs` في `backend/prisma/schema.prisma`

---

## 1. نظرة عامة على المعمارية

### 1.1 نموذج التواصل
نظراً لأن المنظومة السحابية تعمل على استضافة مشتركة (`Libyan Spider / Rodan`) ولأن المحلات قد تتعرض لانقطاعات مؤقتة في الإنترنت، **يعتمد التواصل بين السحابة والمحلي على الاستعلام الدوري عبر HTTPS (`Pull-Based Polling`)**:

1. **الطرف السحابي (المرجع المعتمد):**
   - يحفظ بيانات العملاء والباقات والاشتراكات والأوامر والسجلات في MariaDB.
   - يُنشئ تلقائياً أوامر `sync_package` أو `kill_switch` في جدول `remote_commands` عند حدوث تعديلات مؤثرة على الاشتراك، أو عند إصدار أمر يدوي من الإدارة.
   - يوقّع كل أمر صادر رقمياً باستخدام **المفتاح الخاص (`Private Key`)** السحابي.
2. **الطرف المحلي (`Perfumes_v2`):**
   - يستعلم دورياً من السحابة (وفق `checkIntervalMinutes`) عبر HTTPS.
   - يصادق باستخدام بيانات ربط التركيب المحلي (`domain`، `activationCode`، `deviceId`).
   - يتحقق من **التوقيع الرقمي** السحابي عبر **المفتاح العام (`Public Key`)** المدمج محلياً، ويتحقق من `serverTime` لاكتشاف التلاعب بالساعة قبل تنفيذ أي أمر.
   - يرسل تأكيد الاستلام (`delivered`) وتأكيد نتيجة التنفيذ (`executed` أو `failed`) بشكل منفصل إلى السحابة.
   - يستمر في تشغيل عمليات البيع المحلية بصورة طبيعية إذا تعذر الوصول إلى السحابة مؤقتاً (`01-system-architecture.md`، `04-packages-and-subscriptions.md`).

---

## 2. المصادقة وتدفق ربط الجهاز

### 2.1 ترويسات المصادقة (Authentication Headers)
يجب أن يتضمن كل طلب من المنظومة المحلية إلى `/api/local/*` الترويسات التالية:

| الترويسة | إلزامية | الوصف |
| :--- | :---: | :--- |
| `X-Domain` | نعم | الدومين المخصص للعميل (`subscriptions.domain`) |
| `X-Activation-Code` | نعم | كود التفعيل المبني على معرّف الجهاز (`subscriptions.activation_code`) |
| `X-Device-Id` | نعم | معرّف الجهاز/التركيب المحلي (`subscriptions.device_id`) |
| `Content-Type` | عند `POST` | `application/json` |

> **قاعدة أمان:** يُمنع تمرير `activationCode` أو `deviceId` ضمن معاملات الرابط (`Query Strings`) لتجنب ظهورها في سجلات الخادم أو البروكسي.

### 2.2 قواعد التحقق والربط على الخادم
1. البحث عن `Subscription` عبر `domain` و`activationCode` معاً:
   - في حال عدم التطابق:
     - يُسجل الحدث في `subscription_logs` (`eventType: 'api.local.auth_rejected'`، `status: 'rejected'`، مع تقنيع `activationCode` في `metadata`).
     - يُرجع `401 Unauthorized` (`INVALID_CREDENTIALS`).
2. فحص حالة العميل (`clients.status`):
   - حتى لو كانت `client.status === 'suspended'`، تستمر المصادقة في التعرف على الاشتراك حتى تتمكن المنظومة المحلية من استلام أمر `kill_switch` أو `sync_package` وتطبيق الإيقاف.
3. فحص ربط `deviceId`:
   - **الحالة أ (`subscription.deviceId === null`، `bindingStatus === 'unbound'`):**
     - أول طلب مصادق يربط الجهاز تلقائياً: تحديث `deviceId = X-Device-Id` و`bindingStatus = 'bound'`، وتسجيل `subscription.device_bound` (`status: 'success'`).
   - **الحالة ب (`subscription.deviceId === X-Device-Id`):**
     - تطابق صحيح: التأكد من `bindingStatus = 'bound'` وتحديث `lastVerifiedAt = now()`.
   - **الحالة ج (`subscription.deviceId !== X-Device-Id`):**
     - رفض الطلب برمز `403 Forbidden` (`DEVICE_MISMATCH`).
     - تسجيل الحدث في `subscription_logs` (`eventType: 'api.local.device_mismatch'`، `status: 'rejected'`).
     - عدم إرجاع أي أوامر.

### 2.3 التدوير الآمن لبيانات الاعتماد (تغيير `domain` أو `activationCode`)
- بما أن `activationCode` مبني على `deviceId` وأن `domain` يحدد التركيب المحلي:
  - إذا غيّر المسؤول `domain` أو `activationCode` في السحابة، لن تتمكن المنظومة المحلية من المصادقة بالبيانات القديمة.
  - **قاعدة البروتوكول:** تعديل `domain` أو `activationCode` في السحابة يجب أن يُعيد `bindingStatus = 'unbound'` (ويُفرغ `deviceId = null` عند تغيير `activationCode`) ليتمكن الجهاز المحلي من إعادة الربط بالبيانات الجديدة.

---

## 3. أنواع الأوامر ومحتواها (Payloads)

### 3.1 أمر `sync_package`
يُستخدم لمزامنة **الصورة الكاملة** لإعدادات الاشتراك والخدمات مع المنظومة المحلية (ولا يُرسل كفروقات جزئية أبداً).

**هيكل `payload` (JSON):**
```json
{
  "subscriptionId": 10,
  "clientId": 3,
  "status": "active",
  "startsAt": "2026-12-01T00:00:00.000Z",
  "expiresAt": "2027-12-31T23:59:59.000Z",
  "lan": {
    "enabled": true,
    "maxDevices": 5
  },
  "wan": {
    "enabled": true,
    "checkIntervalMinutes": 60
  }
}
```

- `lan.enabled`: تفعيل أو تعطيل خدمة الشبكة المحلية بشكل مستقل.
- `lan.maxDevices`: الحد الأقصى لأجهزة `LAN` الإضافية (دون `localhost`).
- `wan.enabled`: تفعيل أو تعطيل خدمة الربط الخارجي عبر الإنترنت بشكل مستقل.
- `wan.checkIntervalMinutes`: مدة الفحص الدوري بالدقائق.
- `status`: `'active' | 'expired' | 'suspended'`.
- `expiresAt`: توقيت انتهاء خدمة WAN بصيغة ISO 8601 UTC أو `null` (لاشتراكات LAN فقط).

### 3.2 أمر `kill_switch`
يُستخدم لتعطيل **الاشتراك المحلي بالكامل** (مثلاً عند تعليق العميل أو الاشتراك إدارياً).

**التمييز الواضح عن `sync_package`:**
- تعطيل `wan.enabled` عبر `sync_package` يوقف خدمات الإنترنت فقط، ويستمر العمل على الشبكة المحلية (`LAN`).
- تعطيل `lan.enabled` عبر `sync_package` يوقف أجهزة `LAN` الإضافية مع بقاء الاشتراك معرفاً.
- أمر `kill_switch` يأمر المنظومة المحلية **بإيقاف الاشتراك المحلي بالكامل فوراً**.

**هيكل `payload` (JSON):**
```json
{
  "subscriptionId": 10,
  "clientId": 3,
  "reason": "Administrative suspension",
  "issuedAt": "2026-12-16T13:00:00.000Z"
}
```

---

## 4. التوقيع الرقمي ومنع إعادة التشغيل (Anti-Replay)

### 4.1 التوقيع غير المتماثل (`Ed25519`)
- **الخوارزمية:** `Ed25519` (مدعومة أصلياً في Node.js 20 `crypto`؛ توقيعات Base64 بحجم 64 بايت).
- **إدارة المفاتيح:**
  - **المفتاح الخاص (`Private Key`):** يُحفظ حصرياً في بيئة السحابة (`.env` / إعدادات الخادم خارج Git)، ولا يظهر في الاستجابات أو السجلات أو الواجهة الأمامية.
  - **المفتاح العام (`Public Key`):** يُضمّن في المنظومة المحلية (`Perfumes_v2`) للتحقق من كل أمر قبل تنفيذه.
- **تدوير المفاتيح:** يحمل كل أمر حقل `keyId` (مثل `"k1"`) لدعم تعدد المفاتيح العامة عند تدويرها مستقبلاً.

### 4.2 الرسالة القياسية الموقّعة (Canonical Signed Message)
توقّع السحابة بايتات UTF-8 لكائن JSON مرتّب الحقول بدقة:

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

- تعيد المنظومة المحلية بناء هذه الصيغة القياسية وتتحقق من `signature` (Base64) بالمفتاح العام السحابي.
- **قاعدة الرفض الإلزامية (`06-security-and-signatures.md`):** عند فشل التحقق من التوقيع، يجب على المنظومة المحلية **رفض الأمر وتجاهله** وعدم تطبيق أي تغيير، مع تسجيل محاولة التلاعب محلياً.

### 4.3 وقت الخادم وحماية الساعة ومنع إعادة التشغيل
- تتضمن كل استجابة حقل `serverTime` (بتوقيت UTC ISO 8601).
- تحفظ المنظومة المحلية `lastTrustedServerTime`:
  - إذا كان `serverTime` في استجابة جديدة أقدم من `lastTrustedServerTime - 60s`، يُرفض الطلب كمحاولة إعادة تشغيل.
  - إذا كانت ساعة الجهاز المحلي أقدم من `lastTrustedServerTime`، تكتشف المنظومة إرجاع الساعة ولا تمدد أي صلاحية محلية.
- **منع تكرار تنفيذ الأوامر:** كل أمر يملك `commandId` متزايداً وفريداً، وتنتقل حالته على الخادم (`pending` → `delivered` → `executed` | `failed`)، كما تحتفظ المنظومة المحلية بسجل `executedCommandIds`.

---

## 5. عقود نقاط النهاية (Endpoints Contract)

تُربط جميع النقاط التالية تحت `/api/local` وتتطلب ترويسات المصادقة من القسم 2.1.

### 5.1 جلب الأوامر المعلقة (Poll Pending Commands)
- **المسار:** `GET /api/local/commands/pending`
- **السلوك:**
  - التحقق من المصادقة والربط وتحديث `subscriptions.lastVerifiedAt`.
  - جلب الأوامر من `remote_commands` لهذا الاشتراك حيث `status IN ('pending', 'delivered')` مرتبة تصاعدياً حسب `id` (بحد أقصى `20` أمراً في الطلب).
  - تعيين `sentAt = now()` لأي أمر حالته `pending` ولم يُرسل بعد (`sentAt === null`).
  - توقيع كل أمر بالمفتاح الخاص السحابي.

- **استجابة النجاح (`200 OK`):**
```json
{
  "status": "ok",
  "serverTime": "2026-12-16T13:00:02.000Z",
  "nextCheckAt": "2026-12-16T14:00:02.000Z",
  "data": {
    "subscription": {
      "id": 10,
      "status": "active",
      "wanEnabled": true,
      "checkIntervalMinutes": 60
    },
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
          "expiresAt": "2027-12-31T23:59:59.000Z",
          "lan": {
            "enabled": true,
            "maxDevices": 5
          },
          "wan": {
            "enabled": true,
            "checkIntervalMinutes": 60
          }
        },
        "signature": "BASE64_ED25519_SIGNATURE..."
      }
    ]
  }
}
```
*(عند عدم وجود أوامر معلقة، تُرجع `"commands": []` برمز `200 OK`.)*

---

### 5.2 تأكيد استلام الأمر (Command Delivery Acknowledgment)
- **المسار:** `POST /api/local/commands/:commandId/delivered`
- **الغرض:** تأكيد استلام المنظومة المحلية للأمر والتحقق من توقيعه قبل أو عند جدولته للتنفيذ محلياً.
- **جسم الطلب (اختياري):**
```json
{
  "receivedAt": "2026-12-16T13:00:03.000Z"
}
```
- **انتقال الحالة على الخادم والتكرارية (`Idempotency`):**
  - التحقق من تبعية `:commandId` للاشتراك المصادق (`404` إذا لم يوجد أو كان لعميل آخر).
  - إذا كانت الحالة `pending`: تُحدث إلى `delivered` ويُسجل `deliveredAt = now()` ويُضاف سجل `command.delivered` في `subscription_logs`.
  - **Idempotency:** إذا كانت الحالة مسبقاً `delivered` أو `executed` أو `failed`، يُرجع الخادم `200 OK` دون تغيير `deliveredAt` أو تجاوز الحالة النهائية.

- **استجابة النجاح (`200 OK`):**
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

---

### 5.3 إرسال نتيجة تنفيذ الأمر (Command Execution Report)
- **المسار:** `POST /api/local/commands/:commandId/executed`
- **الغرض:** إبلاغ السحابة بنجاح التنفيذ (`executed`) أو فشله (`failed`).

#### جسم الطلب عند النجاح
```json
{
  "status": "executed",
  "executedAt": "2026-12-16T13:00:05.000Z",
  "result": {
    "success": true,
    "message": "Subscription settings synchronized locally"
  }
}
```

#### جسم الطلب عند الفشل
```json
{
  "status": "failed",
  "executedAt": "2026-12-16T13:00:05.000Z",
  "result": {
    "success": false,
    "errorCode": "LOCAL_STORAGE_WRITE_FAILED",
    "message": "Failed to persist updated LAN device limit"
  }
}
```

- **قواعد التحقق:**
  - يجب أن تكون `status` إما `'executed'` أو `'failed'`.
  - يجب أن تطابق `result.success` قيمة `status` (`true` للنجاح، `false` للفشل).
  - عند `'failed'` يكون `result.message` إلزامياً ويُوصى بتمرير `result.errorCode`.
- **انتقال الحالة والتكرارية (`Idempotency`):**
  - إذا كانت الحالة في القاعدة `pending` أو `delivered`:
    - تُحدّث إلى `body.status`، ويُسجل `executedAt = now()` و`deliveredAt = deliveredAt ?? now()`.
    - عند الفشل يُحفظ `[errorCode] message` في `remote_commands.errorMessage`.
    - يُسجل الحدث في `subscription_logs` مع حفظ `result` كاملاً في `metadata`.
  - **Idempotency:**
    - إذا كانت الحالة النهائية مطابقة (`executed` == `executed` أو `failed` == `failed`): يُرجع `200 OK`.
    - إذا كانت الحالة النهائية مختلفة (مثلاً `executed` مسبقاً وأُرسل `failed`): يُرجع `409 Conflict` (`COMMAND_ALREADY_FINALIZED`).

- **استجابة النجاح (`200 OK`):**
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

---

## 6. دورة حياة الأمر وانتقالات الحالة

```
               (poll)             (POST /delivered)            (POST /executed)
[إنشاء] ──► pending ──────────────────────────────────► delivered ──────────────► executed
               │                                           │
               └────────────(تأكيد تنفيذ مباشر)────────────┴──────────────────────► failed
```

| الحالة | المعنى | الحالات التالية المسموحة |
| :--- | :--- | :--- |
| `pending` | أُنشئ في السحابة وبانتظار التسليم (يبقى `pending` عند انقطاع الشبكة) | `delivered`، `executed`، `failed` |
| `delivered` | استلمته المنظومة المحلية وتحققت من توقيعه (`deliveredAt`) | `executed`، `failed` |
| `executed` | نُفذ بنجاح على المنظومة المحلية (`executedAt`) — **حالة نهائية** | *(لا يوجد)* |
| `failed` | فشل تنفيذ نهائي على المنظومة المحلية (`errorMessage`) — **حالة نهائية** | *(لا يوجد)* |

---

## 7. مصفوفة ارتباط تعديلات الاشتراك بالأوامر

| العملية في السحابة | هل تُنشئ أمراً؟ | نوع الأمر | ملاحظات |
| :--- | :---: | :--- | :--- |
| إنشاء/تعديل بيانات العميل (`name`، `phone`، `email`، `notes`) | **لا** | — | بيانات إدارية لا تؤثر على التشغيل المحلي |
| تعليق العميل (`clients.status = 'suspended'`) | **نعم** | `kill_switch` | إيقاف الاشتراك المحلي عند تعليق العميل |
| إنشاء اشتراك (`POST /subscription`) | **اختياري** | `sync_package` | يستلم المحلي الإعدادات في أول مزامنة/استعلام |
| تعديل `lanEnabled` أو `maxLanDevices` | **نعم** | `sync_package` | صورة إعدادات كاملة |
| تعديل `wanEnabled` أو `checkIntervalMinutes` | **نعم** | `sync_package` | صورة إعدادات كاملة |
| تعديل `expiresAt` أو `startsAt` | **نعم** | `sync_package` | صورة إعدادات كاملة |
| تعليق الاشتراك (`status = 'suspended'`) | **نعم** | `kill_switch` | إيقاف الاشتراك المحلي بالكامل |
| إعادة تفعيل الاشتراك (`status = 'active'`) | **نعم** | `sync_package` | استعادة الإعدادات النشطة الكاملة |
| انتهاء الاشتراك (`status = 'expired'`) | **نعم** | `sync_package` | إرسال `status: 'expired'` |
| تغيير `domain` أو `activationCode` | **لا** *(يعيد تصفير الربط)* | — | يُعيد `bindingStatus = 'unbound'` (و`deviceId = null` عند تغيير الكود) |
| أمر إداري يدوي: مزامنة فورية / إيقاف | **نعم** | `sync_package` / `kill_switch` | يُوثق في `subscription_logs` |

> **تحسين موصى به لمنع التراكم:** قبل إدراج أمر `sync_package` جديد بحالة `pending`، إذا وُجد أمر `sync_package` سابق ما زال `pending` ولم يُرسل بعد لنفس الاشتراك، يُحدّث `payload` الخاص به أو يُلغى الأقدم حتى يطبق المحلي أحدث حالة مباشرة.

---

## 8. سياسة إعادة المحاولة والمهل وأكواد الأخطاء

### 8.1 إعادة المحاولة والمهل (Retry & Timeout)
- **مهلة الطلب (`Timeout`):** `10` ثوانٍ لكل طلب HTTP من المنظومة المحلية.
- **أخطاء الشبكة أو `5xx`:** لا تعدّ المنظومة المحلية الأمر فاشلاً، بل تعيد المحاولة في الدورة التالية أو بتأخير تصاعدي (`15s`، `30s`، `60s` حتى `checkIntervalMinutes`).
- **السحابة عند الانقطاع:** تعذر الاتصال المؤقت لا يحوّل الأمر أبداً إلى `failed` (`07-remote-commands-and-logs.md`).

### 8.2 أكواد الأخطاء القياسية

| رمز HTTP | `errorCode` / الرسالة | السبب |
| :---: | :--- | :--- |
| `400` | `VALIDATION_ERROR` | جسم طلب غير صالح أو غياب `result.message` عند الفشل أو `commandId` غير صالح |
| `401` | `INVALID_CREDENTIALS` | غياب أو عدم تطابق `X-Domain` / `X-Activation-Code` |
| `403` | `DEVICE_MISMATCH` | `X-Device-Id` لا يطابق `subscriptions.device_id` المربوط |
| `404` | `COMMAND_NOT_FOUND` | الأمر غير موجود أو يتبع اشتراكاً آخر |
| `409` | `COMMAND_ALREADY_FINALIZED` | إرسال حالة نهائية متعارضة لأمر أُغلق مسبقاً |
| `500` | `INTERNAL_SERVER_ERROR` | خطأ خادم غير متوقع (دون كشف تفاصيل القاعدة) |

---

## 9. التوافق مع قاعدة البيانات الحالية

بمراجعة جدولي `remote_commands` و`subscription_logs` في [schema.prisma](file:///home/taqniya/Desktop/Cloud-Subscription/backend/prisma/schema.prisma):

- **`remote_commands`:** يضم `id`، `subscriptionId`، `commandType` (`kill_switch` | `sync_package`)، `status` (`pending` | `delivered` | `executed` | `failed`)، `payload` (`Json`)، `errorMessage` (`Text`)، `sentAt`، `deliveredAt`، `executedAt`، `createdAt`، `updatedAt`.
- **`subscription_logs`:** يضم `id`، `subscriptionId`، `clientId`، `packageId`، `remoteCommandId`، `eventType`، `status`، `message`، `metadata` (`Json`)، `createdAt`.

**الخلاصة:**
1. **لا توجد أي تعديلات إلزامية مطلوبة على قاعدة البيانات**؛ الجدولان الحاليان يدعمان دورة الحياة كاملة (`payload`، `errorMessage`، و`subscription_logs.metadata` المرتبط بـ `remoteCommandId`).
2. **ملاحظة اختيارية:** إذا احتاجت واجهة الإدارة مستقبلاً عرض `result.message` للنجاح مباشرة من `remote_commands` دون ربط `subscription_logs`، يمكن إضافة عمود `resultMessage` (`Text?`) اختيارياً لاحقاً.

---

## 10. متطلبات التنفيذ في المنظومة المحلية (`Perfumes_v2`)

1. تضمين **المفتاح العام (`Public Key` - `Ed25519`)** ومعرّفه `keyId` في إعدادات المنظومة المحلية.
2. حفظ `domain` و`activationCode` و`deviceId` محلياً وإرسالها عبر ترويسات `X-Domain` و`X-Activation-Code` و`X-Device-Id` فوق HTTPS.
3. تشغيل مهمة دورية في الخلفية تستعلم من `GET /api/local/commands/pending` كل `checkIntervalMinutes` (بمهلة `10s`).
4. عند استلام الاستجابة:
   - التحقق من `serverTime` مقارنةً بـ `lastTrustedServerTime` (حماية من إرجاع الساعة).
   - المرور على الأوامر تصاعدياً حسب `commandId`:
     1. فحص `executedCommandIds` محلياً: إذا نُفذ الأمر سابقاً، يُتجاوز التنفيذ وتُعاد مزامنة `POST /executed` فقط.
     2. التحقق من `signature` بالمفتاح العام؛ إذا فشل التحقق يُرفض الأمر ويُسجل محلياً.
     3. إرسال `POST /api/local/commands/:commandId/delivered`.
     4. تنفيذ `sync_package` (حفظ `lan` و`wan` و`status` و`expiresAt` محلياً) أو `kill_switch` (تعطيل الاشتراك المحلي).
     5. حفظ `commandId` في `executedCommandIds` (عند النجاح) وإرسال `POST /api/local/commands/:commandId/executed` بحالة `executed` أو `failed`.
5. عدم إيقاف عمليات البيع المحلية مطلقاً عند تعذر الوصول إلى السحابة.

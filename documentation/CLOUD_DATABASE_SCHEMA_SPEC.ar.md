# مواصفة مخطط قاعدة البيانات السحابية (مسودة محدّثة — بانتظار الاعتماد النهائي)

> **الحالة:** مسودة مقترحة محدّثة (بانتظار الاعتماد النهائي)  
> **البيئة المستهدفة:** MariaDB (>= 10.6، ترميز `utf8mb4` / `utf8mb4_unicode_ci`) عبر Prisma (`provider = "mysql"`)  
> **النطاق:** منظومة الاشتراكات السحابية — 5 جداول أعمال أساسية فقط

---

## 1. النطاق والافتراضات

### 1.1 الجداول الداخلة في النطاق
وفقاً لملف [decumention/README.md](file:///home/taqniya/Desktop/Cloud-Subscription/decumention/README.md#L37)، تتكون قاعدة البيانات السحابية من **خمسة جداول أعمال أساسية فقط**:
1. `clients` (العملاء)
2. `packages` (إعدادات الخدمات / الباقات الخاصة بكل عميل)
3. `subscriptions` (الاشتراكات)
4. `remote_commands` (الأوامر عن بُعد)
5. `subscription_logs` (سجلات الأحداث والعمليات)

### 1.2 نموذج العمل الأساسي (المؤكد من مالك المشروع)
- يملك كل عميل **إعدادات خدمات مستقلة** في جدول `packages` (لا توجد قوالب باقات عامة مشتركة بين العملاء). تعديل إعدادات `packages` لعميل معين لا يؤثر إطلاقاً على أي عميل آخر.
- لكل منظومة محلية (POS) على جهاز العميل معرّف جهاز واحد (`device_id`)، ومفتاح تفعيل واحد (`activation_code`) مبني على `device_id` ولا يتكرر بين الأجهزة، ودومين واحد (`domain`) يُرسل عند تفعيل خدمة الـ WAN.
- بناءً على ذلك: **كل تركيب/منظومة محلية = سجل واحد في `subscriptions`**، يرتبط بسجل واحد من جدول `packages` مملوك لنفس العميل ويجمع إعدادات الـ LAN (`lan_enabled`، `max_lan_devices`) وإعدادات الـ WAN (`wan_enabled`، `check_interval_minutes`).
- **قاعدة احتساب أجهزة LAN (مؤكدة):** الحقل `max_lan_devices` يحسب **الأجهزة الإضافية فقط** دون احتساب الجهاز الرئيسي `localhost` (`04-packages-and-subscriptions.md`).

### 1.3 ما هو خارج النطاق (مستبعد صراحةً)
- **جداول المنظومة المحلية:** `lan_devices` و`lan_device_role` و`remote_subscriptions` تخص المنظومة المحلية (`Perfumes_v2`) ولا تُنشأ في قاعدة البيانات السحابية.
- **الوحدات المستبعدة (`00-scope-and-goals.md`):** لا بوابات دفع إلكتروني، لا فواتير، لا نظام محاسبي، لا بوابة ذاتية للعميل، ولا حسابات للعملاء النهائيين.
- **جداول مصادقة الإدارة:** خطوة مستقلة لاحقاً (الخطوة 3 في `09-implementation-roadmap.md`) ومستبعدة من هذا المخطط.
- **القيود التقنية (`GEMINI.md`):** MariaDB فقط (`provider = "mysql"` في Prisma). لا PostgreSQL ولا Redis ولا Docker ولا microservices.

### 1.4 اصطلاحات التسمية والتوقيت
- **أسماء الجداول والأعمدة:** بصيغة `snake_case` في MariaDB (عبر `@@map` / `@map` في Prisma).
- **التوقيتات:** تُحفظ جميع التوقيتات بتوقيت UTC باستخدام `DATETIME(3)` لدقة الميلي ثانية والتوافق الكامل مع `@default(now())` و`@updatedAt` في Prisma.
- **المفاتيح الأساسية (PK):** `INT UNSIGNED AUTO_INCREMENT` لجداول `clients` و`packages` و`subscriptions` و`remote_commands`؛ و`BIGINT UNSIGNED AUTO_INCREMENT` لجدول `subscription_logs`.

---

## 2. المخطط المقترح للجداول الخمسة

### 2.1 جدول `clients` (العملاء)
يحفظ السجل المركزي لكل محل أو عميل (`03-clients-and-installations.md`).

| العمود | نوع MariaDB | السماح بـ NULL | القيمة الافتراضية | القيود والمفاتيح | المصدر |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [مقترح] |
| `name` | `VARCHAR(191)` | `NOT NULL` | — | اسم المحل أو العميل | [موثق: `03`] |
| `phone` | `VARCHAR(50)` | `NULL` | `NULL` | رقم الهاتف للتواصل | [مقترح من `03`] |
| `email` | `VARCHAR(191)` | `NULL` | `NULL` | البريد الإلكتروني للتواصل | [مقترح من `03`] |
| `status` | `ENUM('active', 'suspended')` | `NOT NULL` | `'active'` | حالة حساب العميل | [موثق: `03`] |
| `notes` | `TEXT` | `NULL` | `NULL` | ملاحظات إدارية | [موثق: `03`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | تاريخ الإنشاء | [مقترح] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | تاريخ آخر تعديل | [مقترح] |

**الفهارس:**
- `PRIMARY KEY (id)`
- `INDEX idx_clients_status (status)`
- `INDEX idx_clients_name (name)`

---

### 2.2 جدول `packages` (إعدادات الخدمات المملوكة للعميل)
يحفظ إعدادات الخدمات **الخاصة بكل عميل على حدة** (تفعيل LAN/WAN، حد أجهزة LAN الإضافية، ومدة الفحص الدوري).

| العمود | نوع MariaDB | السماح بـ NULL | القيمة الافتراضية | القيود والمفاتيح | المصدر |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [مقترح] |
| `client_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK -> clients(id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [نموذج مؤكد] |
| `name` | `VARCHAR(191)` | `NOT NULL` | — | اسم الخدمة/الباقة لدى العميل (`UNIQUE (client_id, name)`) | [موثق: `04`]، النطاق [مؤكد] |
| `lan_enabled` | `BOOLEAN` (`TINYINT(1)`) | `NOT NULL` | `1` (`true`) | هل خدمة LAN مفعّلة | [نموذج مؤكد] |
| `max_lan_devices` | `INT UNSIGNED` | `NOT NULL` | `0` | الحد الأقصى لأجهزة LAN الإضافية (دون `localhost`) | [موثق: `04`، مؤكد] |
| `wan_enabled` | `BOOLEAN` (`TINYINT(1)`) | `NOT NULL` | `0` (`false`) | هل خدمة الوصول عبر الإنترنت WAN مفعّلة | [موثق: `04`] |
| `check_interval_minutes` | `INT UNSIGNED` | `NOT NULL` | `60` | مدة الفحص الدوري بالسحابة (بالدقائق) | [موثق: `04`]، الوحدة [مقترح] |
| `is_active` | `BOOLEAN` (`TINYINT(1)`) | `NOT NULL` | `1` (`true`) | إتاحة الإعدادات للاشتراك | [موثق: `04`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | تاريخ الإنشاء | [مقترح] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | تاريخ آخر تعديل | [مقترح] |

**الفهارس والمفاتيح:**
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_packages_id_client (id, client_id)` *(لدعم المفتاح الأجنبي المركب من `subscriptions` لضمان عزل العملاء)*
- `UNIQUE KEY uq_packages_client_name (client_id, name)` *(يمنع تكرار الاسم لدى العميل نفسه مع السماح بتكراره بين عملاء مختلفين)*
- `INDEX idx_packages_client_id (client_id)`
- `INDEX idx_packages_is_active (is_active)`

---

### 2.3 جدول `subscriptions` (الاشتراكات)
يربط العميل بإعدادات خدماته الخاصة (`packages`) مع بيانات ربط المنظومة المحلية (`domain`، `activation_code`، `device_id`) وحالة الاشتراك وتاريخ الانتهاء وآخر تحقق (`03`، `04`، `05`).

| العمود | نوع MariaDB | السماح بـ NULL | القيمة الافتراضية | القيود والمفاتيح | المصدر |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [مقترح] |
| `client_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK -> clients(id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [موثق: `04`] |
| `package_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK (package_id, client_id) -> packages(id, client_id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [نموذج مؤكد] |
| `domain` | `VARCHAR(255)` | `NOT NULL` | — | `UNIQUE` (`uq_subscriptions_domain`) | [موثق: `03`، `04`] |
| `activation_code` | `VARCHAR(128)` | `NOT NULL` | — | `UNIQUE` (`uq_subscriptions_activation_code`) | [موثق: `03`، `04`، مؤكد] |
| `device_id` | `VARCHAR(191)` | `NULL` | `NULL` | `UNIQUE` (`uq_subscriptions_device_id`)؛ MariaDB تسمح بتعدد قيم `NULL` | [موثق: `03`، مؤكد] |
| `binding_status` | `ENUM('unbound', 'bound', 'mismatch')` | `NOT NULL` | `'unbound'` | حالة ربط المنظومة المحلية | [موثق: `03`]، القيم [مقترح] |
| `status` | `ENUM('active', 'expired', 'suspended')` | `NOT NULL` | `'active'` | حالة دورة حياة الاشتراك | [موثق: `02`، `04`]، القيم [مقترح] |
| `starts_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | تاريخ بداية الاشتراك | [مقترح] |
| `expires_at` | `DATETIME(3)` | `NOT NULL` | — | تاريخ انتهاء الاشتراك | [موثق: `04`] |
| `last_verified_at` | `DATETIME(3)` | `NULL` | `NULL` | توقيت آخر تحقق/مزامنة ناجحة | [موثق: `04`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | تاريخ الإنشاء | [مقترح] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | تاريخ آخر تعديل | [مقترح] |

**الفهارس:**
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_subscriptions_domain (domain)`
- `UNIQUE KEY uq_subscriptions_activation_code (activation_code)`
- `UNIQUE KEY uq_subscriptions_device_id (device_id)`
- `INDEX idx_subscriptions_client_id (client_id)`
- `INDEX idx_subscriptions_package_client (package_id, client_id)`
- `INDEX idx_subscriptions_status_expires_at (status, expires_at)`

---

### 2.4 جدول `remote_commands` (الأوامر عن بُعد)
يتتبع أوامر `kill_switch` و`sync_package` الصادرة من لوحة الإدارة السحابية إلى المنظومة المحلية (`07-remote-commands-and-logs.md`).

| العمود | نوع MariaDB | السماح بـ NULL | القيمة الافتراضية | القيود والمفاتيح | المصدر |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [مقترح] |
| `subscription_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK -> subscriptions(id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [موثق: `07`] |
| `command_type` | `ENUM('kill_switch', 'sync_package')` | `NOT NULL` | — | نوع الأمر | [موثق: `07`] |
| `status` | `ENUM('pending', 'delivered', 'executed', 'failed')` | `NOT NULL` | `'pending'` | حالة تنفيذ الأمر | [موثق: `07`]، `delivered` [مقترح] |
| `payload` | `JSON` | `NULL` | `NULL` | بيانات/توقيع إضافي للأمر عند الحاجة | [مقترح] |
| `error_message` | `TEXT` | `NULL` | `NULL` | تفاصيل الفشل عند `status = 'failed'` | [مقترح] |
| `sent_at` | `DATETIME(3)` | `NULL` | `NULL` | وقت محاولة الإرسال الأولى | [موثق: `08`] |
| `delivered_at` | `DATETIME(3)` | `NULL` | `NULL` | وقت تأكيد الاستلام من المنظومة المحلية | [موثق: `07`] |
| `executed_at` | `DATETIME(3)` | `NULL` | `NULL` | وقت تأكيد التنفيذ من المنظومة المحلية | [موثق: `07`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | تاريخ الإنشاء | [مقترح] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | تاريخ آخر تعديل | [مقترح] |

**الفهارس:**
- `PRIMARY KEY (id)`
- `INDEX idx_remote_commands_sub_status (subscription_id, status)` *(لتسريع جلب الأوامر المعلقة لاشتراك معين)*
- `INDEX idx_remote_commands_created_at (created_at)`

---

### 2.5 جدول `subscription_logs` (سجلات الأحداث والعمليات)
سجل تدقيق (Append-only) لعمليات الإدارة، طلبات التحقق والمزامنة، تغييرات إعدادات الخدمات (مع القيم القديمة والجديدة في `metadata`)، دورة حياة الأوامر عن بُعد، والطلبات المرفوضة (`07-remote-commands-and-logs.md`).

| العمود | نوع MariaDB | السماح بـ NULL | القيمة الافتراضية | القيود والمفاتيح | المصدر |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [مقترح] |
| `subscription_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> subscriptions(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [مقترح من `07`] |
| `client_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> clients(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [مقترح من `07`] |
| `package_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> packages(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [مقترح من `07`] |
| `remote_command_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> remote_commands(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [مقترح من `07`] |
| `event_type` | `VARCHAR(100)` | `NOT NULL` | — | مثل: `client.created`، `package.updated`، `api.wan_check.rejected`، `command.executed` | [موثق: `07`]، الصيغة [مقترح] |
| `status` | `ENUM('success', 'rejected', 'failed')` | `NOT NULL` | **لا يوجد** *(يجب تمريرها صراحةً)* | نتيجة الحدث المسجل | [موثق: `07`]، بدون افتراضي [مؤكد] |
| `message` | `TEXT` | `NULL` | `NULL` | وصف مختصر أو سبب الرفض | [مقترح] |
| `metadata` | `JSON` | `NULL` | `NULL` | سياق منظم (الدومين، الكود المقنّع، القيم القديمة/الجديدة، IP) | [مقترح] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | توقيت الحدث (للقراءة والإضافة فقط) | [مقترح] |

**الفهارس:**
- `PRIMARY KEY (id)`
- `INDEX idx_logs_subscription_created (subscription_id, created_at)`
- `INDEX idx_logs_client_created (client_id, created_at)`
- `INDEX idx_logs_package_created (package_id, created_at)`
- `INDEX idx_logs_command_id (remote_command_id)`
- `INDEX idx_logs_event_type_created (event_type, created_at)`

---

## 3. العلاقات والتعددية (Relationships & Cardinality)

```
clients (1) ──────────< (N) packages
   │ (1)                       │ (1)
   │                           │
   └──────< (N) subscriptions >┘  (محمي بمفتاح أجنبي مركب: (package_id, client_id))
                     │ (1)
                     ▼ (N)
              remote_commands

clients (0..1) ────────< (N) subscription_logs
packages (0..1) ───────< (N) subscription_logs
subscriptions (0..1) ──< (N) subscription_logs
remote_commands (0..1) < (N) subscription_logs
```

| الجدول الأب | الجدول التابع | التعددية | المفتاح الأجنبي | عند الحذف (On Delete) | عند التحديث (On Update) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `clients` | `packages` | `1 : N` | `packages.client_id` | `RESTRICT` | `CASCADE` |
| `clients` | `subscriptions` | `1 : N` | `subscriptions.client_id` | `RESTRICT` | `CASCADE` |
| `packages` | `subscriptions` | `1 : N` | `subscriptions.(package_id, client_id)` -> `packages.(id, client_id)` | `RESTRICT` | `CASCADE` |
| `subscriptions` | `remote_commands` | `1 : N` | `remote_commands.subscription_id` | `RESTRICT` | `CASCADE` |
| `subscriptions` | `subscription_logs` | `0..1 : N` | `subscription_logs.subscription_id` | `SET NULL` | `CASCADE` |
| `clients` | `subscription_logs` | `0..1 : N` | `subscription_logs.client_id` | `SET NULL` | `CASCADE` |
| `packages` | `subscription_logs` | `0..1 : N` | `subscription_logs.package_id` | `SET NULL` | `CASCADE` |
| `remote_commands` | `subscription_logs` | `0..1 : N` | `subscription_logs.remote_command_id` | `SET NULL` | `CASCADE` |

---

## 4. ملخص القيود والفهارس

| الجدول | اسم القيد / الفهرس | النوع | الأعمدة | الغرض |
| :--- | :--- | :--- | :--- | :--- |
| `clients` | `idx_clients_status` | Index | `status` | تصفية العملاء النشطين/الموقوفين |
| `clients` | `idx_clients_name` | Index | `name` | البحث باسم العميل أو المحل |
| `packages` | `uq_packages_id_client` | Unique | `id, client_id` | هدف للمفتاح الأجنبي المركب في `subscriptions` |
| `packages` | `uq_packages_client_name` | Unique | `client_id, name` | منع تكرار اسم الخدمة لدى العميل نفسه |
| `packages` | `idx_packages_client_id` | Index | `client_id` | عرض إعدادات الخدمات الخاصة بالعميل |
| `packages` | `idx_packages_is_active` | Index | `is_active` | تصفية الإعدادات الفعّالة |
| `subscriptions` | `uq_subscriptions_domain` | Unique | `domain` | منع تكرار الدومين (`03`) |
| `subscriptions` | `uq_subscriptions_activation_code` | Unique | `activation_code` | منع تكرار كود التفعيل (`03`) |
| `subscriptions` | `uq_subscriptions_device_id` | Unique | `device_id` | منع تكرار `device_id` المربوط بين المنظومات (يسمح بتعدد `NULL`) |
| `subscriptions` | `idx_subscriptions_client_id` | Index | `client_id` | عرض اشتراكات العميل |
| `subscriptions` | `idx_subscriptions_package_client` | Index | `package_id, client_id` | فهرس المفتاح الأجنبي المركب |
| `subscriptions` | `idx_subscriptions_status_expires_at` | Composite Index | `status, expires_at` | استعلامات لوحة المتابعة والانتهاء |
| `remote_commands` | `idx_remote_commands_sub_status` | Composite Index | `subscription_id, status` | جلب الأوامر المعلقة لاشتراك معين |
| `remote_commands` | `idx_remote_commands_created_at` | Index | `created_at` | ترتيب الأوامر زمنياً |
| `subscription_logs` | `idx_logs_subscription_created` | Composite Index | `subscription_id, created_at` | سجل أحداث الاشتراك |
| `subscription_logs` | `idx_logs_client_created` | Composite Index | `client_id, created_at` | سجل أحداث العميل |
| `subscription_logs` | `idx_logs_package_created` | Composite Index | `package_id, created_at` | سجل تعديلات إعدادات الخدمة |
| `subscription_logs` | `idx_logs_command_id` | Index | `remote_command_id` | سجل متابعة الأمر |
| `subscription_logs` | `idx_logs_event_type_created` | Composite Index | `event_type, created_at` | التصفية حسب نوع الحدث والتاريخ |

---

## 5. تعريفات الحالات والقيم (Enums)

| الجدول.العمود | القيم | المعنى | المصدر |
| :--- | :--- | :--- | :--- |
| `clients.status` | `active` | العميل نشط ومسموح له بالعمل | [موثق: `03`] |
| | `suspended` | العميل موقوف إدارياً | [موثق: `03`] |
| `subscriptions.status` | `active` | الاشتراك نشط (خاضع لتاريخ `expires_at`) | [موثق: `02`، `04`] |
| | `expired` | انتهت صلاحية الاشتراك (`expires_at`) | [موثق: `02`، `04`] |
| | `suspended` | الاشتراك موقوف يدوياً من الإدارة | [موثق: `02`، `04`] |
| `subscriptions.binding_status` | `unbound` | لم يُربط بعد بمنظومة محلية/جهاز | [مقترح من `03`] |
| | `bound` | مربوط بدومين وكود تفعيل (و`device_id`) | [مقترح من `03`] |
| | `mismatch` | فشل التحقق بسبب عدم تطابق الدومين أو الجهاز أو الكود | [مقترح من `03`] |
| `remote_commands.command_type` | `kill_switch` | إيقاف الوصول الخارجي/WAN على المنظومة المحلية | [موثق: `07`] |
| | `sync_package` | طلب مزامنة بيانات الباقة والاشتراك للمنظومة المحلية | [موثق: `07`] |
| `remote_commands.status` | `pending` | أُنشئ وبانتظار التسليم (يبقى `pending` عند انقطاع الاتصال المؤقت) | [موثق: `07`] |
| | `delivered` | أكدت المنظومة المحلية استلامه (سُجل `delivered_at`) | [مقترح من `07`] |
| | `executed` | أكدت المنظومة المحلية تنفيذه (سُجل `executed_at`) | [موثق: `07`] |
| | `failed` | فشل نهائي (ليس تعذر اتصال مؤقتاً) | [موثق: `07`] |
| `subscription_logs.status` | `success` | نجحت العملية أو التحقق | [موثق: `07`] |
| | `rejected` | رُفض الطلب (عدم تطابق دومين أو كود تفعيل أو توقيع) | [موثق: `07`] |
| | `failed` | فشلت العملية بسبب خطأ نظام أو تنفيذ | [موثق: `07`] |

---

## 6. قواعد العمل (Business Rules)

1. **عزل خدمات كل عميل (مؤكد):** تنتمي صفوف `packages` لعميل محدد (`client_id`)، ويفرض جدول `subscriptions` التطابق عبر المفتاح الأجنبي المركب `(package_id, client_id)`؛ لذا فإن تعديل حدود عميل (`max_lan_devices` أو `wan_enabled`) لا يؤثر على أي عميل آخر.
2. **احتساب أجهزة LAN (مؤكد):** يحسب `packages.max_lan_devices` الأجهزة **الإضافية** فقط دون احتساب الجهاز الرئيسي `localhost`.
3. **استقلالية التشغيل المحلي عن WAN (`01`، `04`، `08`):** إيقاف `wan_enabled` أو تعليق/انتهاء الاشتراك لا يوقف عمل المنظومة المحلية داخل المحل.
4. **تفرد هوية التركيب المحلي (مؤكد):** قيم `activation_code` (المبني على `device_id`) و`domain` و`device_id` (عند عدم كونه `NULL`) فريدة عالمياً على مستوى `subscriptions`.
5. **إعادة محاولة الأوامر (`07`):** تعذر الاتصال المؤقت يبقي حالة الأمر `pending` لتستلمه المنظومة المحلية عند عودة الاتصال، وتُستخدم `failed` للفشل النهائي فقط.
6. **فصل توقيتات الأوامر (`07`، `08`):** يُسجل كل من `sent_at` و`delivered_at` و`executed_at` بشكل مستقل.
7. **إلزامية حالة السجل وعدم التعديل (`07`):** جدول `subscription_logs` للإضافة فقط (بدون `updated_at`)، وحقل `status` بدون قيمة افتراضية لإلزام النظام بتحديد `success` أو `rejected` أو `failed` صراحةً، مع حفظ القيم القديمة والجديدة في `metadata` عند تعديل الخدمات.

---

## 7. ملخص القرارات المحسومة والمقترحة

| # | القرار | الحالة | المواصفة المختارة |
| :---: | :--- | :--- | :--- |
| 7.1 | نوع المفاتيح الأساسية (PK) | مقترح | `INT UNSIGNED` للجداول الأربعة الأساسية، و`BIGINT UNSIGNED` لجدول `subscription_logs` |
| 7.2 | تعدد الاشتراكات للعميل | مؤكد | `1 : N` (يدعم تعدد الفروع/المنظومات للعميل الواحد) |
| 7.3 | ملكية الباقات وعزل العملاء | مؤكد | `packages.client_id` + مفتاح أجنبي مركب `(package_id, client_id)` في `subscriptions` |
| 7.4 | تفرد اسم الخدمة/الباقة | مؤكد | تفرد على مستوى العميل فقط: `UNIQUE (client_id, name)` |
| 7.5 | قاعدة احتساب `max_lan_devices` | مؤكد | الأجهزة الإضافية فقط دون احتساب `localhost` |
| 7.6 | تفرد `domain` و`activation_code` و`device_id` | مؤكد | `UNIQUE` عالمياً للحقول الثلاثة (`device_id` يقبل `NULL` مع السماح بتعدد `NULL` في MariaDB) |
| 7.7 | حقول التواصل في `clients` | مقترح | فصل `phone` (`VARCHAR(50)`) و`email` (`VARCHAR(191)`) |
| 7.8 | وحدة مدة الفحص الدوري | مقترح | بالدقائق `check_interval_minutes` (`INT UNSIGNED`، افتراضياً `60`) |
| 7.9 | حالة `delivered` في `remote_commands.status` | مقترح | `ENUM('pending', 'delivered', 'executed', 'failed')` |
| 7.10 | المفاتيح الأجنبية وحالة `subscription_logs` | مؤكد | مفاتيح أجنبية قابلة للـ `NULL` (`subscription_id`، `client_id`، `package_id`، `remote_command_id`)، وحقل `status` بدون قيمة افتراضية |
| 7.11 | سلوك الحذف (`ON DELETE`) | مقترح | `RESTRICT` على العلاقات الأساسية، و`SET NULL` على علاقات `subscription_logs` |

---

## 8. القائمة النهائية للاعتماد (Final Approval Checklist)

قبل تنفيذ `backend/prisma/schema.prisma` وإنشاء أول Prisma migration:

- [ ] اعتماد نطاق الجداول الخمسة فقط (`clients`، `packages`، `subscriptions`، `remote_commands`، `subscription_logs`) دون جداول إضافية.
- [ ] اعتماد ملكية `packages` للعميل (`client_id` + `lan_enabled` + `max_lan_devices` + `wan_enabled`) والمفتاح الأجنبي المركب `(package_id, client_id)` في `subscriptions`.
- [ ] اعتماد التفرد المركب `UNIQUE (client_id, name)` في `packages`.
- [ ] اعتماد التفرد العالمي `UNIQUE` على `subscriptions.domain` و`subscriptions.activation_code` و`subscriptions.device_id` (مع السماح بـ `NULL` لـ `device_id`).
- [ ] اعتماد أنواع المفاتيح الأساسية `INT UNSIGNED` (و`BIGINT UNSIGNED` لـ `subscription_logs`).
- [ ] اعتماد حقلي التواصل (`phone` و`email`) في `clients` ووحدة الدقائق (`check_interval_minutes`) في `packages`.
- [ ] اعتماد حالات `remote_commands.status` الأربع (`pending`، `delivered`، `executed`، `failed`).
- [ ] اعتماد المفاتيح الأجنبية القابلة للـ `NULL` في `subscription_logs` وإلزامية `status` بدون قيمة افتراضية.
- [ ] اعتماد `ON DELETE RESTRICT` للعلاقات الأساسية و`ON DELETE SET NULL` لسجلات `subscription_logs`.

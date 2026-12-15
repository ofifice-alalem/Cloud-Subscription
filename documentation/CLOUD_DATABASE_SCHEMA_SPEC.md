# Cloud Database Schema Specification (Proposed — Pending Approval)

> **Status:** Draft Proposal (Pending Formal Approval)  
> **Target Environment:** MariaDB (>= 10.6, `utf8mb4` / `utf8mb4_unicode_ci`) via Prisma (`provider = "mysql"`)  
> **Scope:** Cloud Subscription Management System — 5 Core Business Tables Only

---

## 1. Scope & Assumptions

### 1.1 In-Scope Tables
Per [decumention/README.md](file:///home/taqniya/Desktop/Cloud-Subscription/decumention/README.md#L37), the cloud database consists of **exactly five** core business tables:
1. `clients`
2. `packages`
3. `subscriptions`
4. `remote_commands`
5. `subscription_logs`

### 1.2 Out-of-Scope (Explicitly Excluded)
- **Local System Tables:** `lan_devices`, `lan_device_role`, and `remote_subscriptions` belong exclusively to the local POS system (`Perfumes_v2`) and MUST NOT be created in the cloud database.
- **Excluded Modules (`00-scope-and-goals.md`):** No payment gateways, invoices, accounting tables, customer self-service portals, or end-customer accounts.
- **Admin Authentication Tables:** Mentioned as a separate future step (Step 3 in `09-implementation-roadmap.md`); excluded from this schema task.
- **Infrastructure Constraints (`GEMINI.md`):** MariaDB only (`mysql` Prisma provider). No PostgreSQL, Redis, Docker, or microservices.

### 1.3 Source Basis & Attribution
- **Note on Proposal File:** No separate database tables proposal document exists in the repository beyond [decumention/README.md](file:///home/taqniya/Desktop/Cloud-Subscription/decumention/README.md) and `decumention/00-scope-and-goals.md` through `09-implementation-roadmap.md`.
- As stated in `decumention/README.md` (lines 7 & 40), those documents are planning references rather than final field-level specifications. Accordingly, every element below is tagged as:
  - **[Documented]**: Directly supported by `decumention/00`–`09` or `README.md`.
  - **[Proposed]**: Concrete implementation detail proposed to resolve an undefined specification; requires explicit approval before coding.

### 1.4 Timestamp & Naming Conventions **[Proposed]**
- **Table & Column Naming:** `snake_case` in MariaDB (`@@map` / `@map` in Prisma if PascalCase models are used).
- **Timestamps:** All timestamps stored in UTC using `DATETIME(3)` for millisecond precision and full Prisma `@default(now())` / `@updatedAt` compatibility.
- **Primary Keys:** `INT UNSIGNED AUTO_INCREMENT` (proposed; see Section 7.1 for `BIGINT` / `UUID` alternatives).

---

## 2. Proposed Schema for All Five Tables

### 2.1 `clients`
Stores central records for each shop/customer (`03-clients-and-installations.md`).

| Column | MariaDB Type | Null | Default | Constraints / Keys | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [Proposed] |
| `name` | `VARCHAR(191)` | `NOT NULL` | — | Shop or client name | [Documented: `03`] |
| `phone` | `VARCHAR(50)` | `NULL` | `NULL` | Contact phone | [Proposed from `03`] |
| `email` | `VARCHAR(191)` | `NULL` | `NULL` | Contact email | [Proposed from `03`] |
| `status` | `ENUM('active', 'suspended')` | `NOT NULL` | `'active'` | Client account state | [Documented: `03`] |
| `notes` | `TEXT` | `NULL` | `NULL` | Administrative notes | [Documented: `03`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Record creation time | [Proposed] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | Last update time | [Proposed] |

**Indexes:**
- `PRIMARY KEY (id)`
- `INDEX idx_clients_status (status)` **[Proposed]**
- `INDEX idx_clients_name (name)` **[Proposed]**

---

### 2.2 `packages`
Defines subscription plan templates, LAN device limits, WAN availability, and check intervals (`04-packages-and-subscriptions.md`).

| Column | MariaDB Type | Null | Default | Constraints / Keys | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [Proposed] |
| `name` | `VARCHAR(191)` | `NOT NULL` | — | `UNIQUE` (`uq_packages_name`) | [Documented: `04`], uniqueness [Proposed] |
| `max_lan_devices` | `INT UNSIGNED` | `NOT NULL` | `0` | Additional LAN devices excluding `localhost` | [Documented: `04`] |
| `wan_enabled` | `BOOLEAN` (`TINYINT(1)`) | `NOT NULL` | `0` (`false`) | Whether WAN access is enabled | [Documented: `04`] |
| `check_interval_minutes` | `INT UNSIGNED` | `NOT NULL` | `60` | Periodic cloud check interval (unit: minutes [Proposed]) | [Documented: `04`] |
| `is_active` | `BOOLEAN` (`TINYINT(1)`) | `NOT NULL` | `1` (`true`) | Available for new subscriptions | [Documented: `04`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Record creation time | [Proposed] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | Last update time | [Proposed] |

**Indexes:**
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_packages_name (name)` **[Proposed]**
- `INDEX idx_packages_is_active (is_active)` **[Proposed]**

---

### 2.3 `subscriptions`
Links a `client` and `package` with binding credentials (`domain`, `activation_code`, `device_id`), lifecycle status, expiration, and last verification timestamp (`03-clients-and-installations.md`, `04-packages-and-subscriptions.md`).

| Column | MariaDB Type | Null | Default | Constraints / Keys | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [Proposed] |
| `client_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK -> clients(id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [Documented: `04`] |
| `package_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK -> packages(id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [Documented: `04`] |
| `domain` | `VARCHAR(255)` | `NOT NULL` | — | `UNIQUE` (`uq_subscriptions_domain`) | [Documented: `03`, `04`] |
| `activation_code` | `VARCHAR(128)` | `NOT NULL` | — | `UNIQUE` (`uq_subscriptions_activation_code`) | [Documented: `03`, `04`] |
| `device_id` | `VARCHAR(191)` | `NULL` | `NULL` | Bound local device identifier when applicable | [Documented: `03`] |
| `binding_status` | `ENUM('unbound', 'bound', 'mismatch')` | `NOT NULL` | `'unbound'` | Installation binding state | [Documented: `03`], enum values [Proposed] |
| `status` | `ENUM('active', 'expired', 'suspended')` | `NOT NULL` | `'active'` | Subscription lifecycle state | [Documented: `02`, `04`], enum values [Proposed] |
| `starts_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Subscription start date | [Proposed] |
| `expires_at` | `DATETIME(3)` | `NOT NULL` | — | Subscription expiration date | [Documented: `04`] |
| `last_verified_at` | `DATETIME(3)` | `NULL` | `NULL` | Last known successful WAN check/sync | [Documented: `04`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Record creation time | [Proposed] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | Last update time | [Proposed] |

**Indexes:**
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_subscriptions_domain (domain)` **[Documented: `03`]**
- `UNIQUE KEY uq_subscriptions_activation_code (activation_code)` **[Documented: `03`]**
- `INDEX idx_subscriptions_client_id (client_id)`
- `INDEX idx_subscriptions_package_id (package_id)`
- `INDEX idx_subscriptions_status_expires_at (status, expires_at)` **[Proposed]**
- `INDEX idx_subscriptions_device_id (device_id)` **[Proposed]**

---

### 2.4 `remote_commands`
Tracks `kill_switch` and `sync_package` commands issued from the cloud admin panel to a subscription's local installation (`07-remote-commands-and-logs.md`).

| Column | MariaDB Type | Null | Default | Constraints / Keys | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [Proposed] |
| `subscription_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK -> subscriptions(id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [Documented: `07`] |
| `command_type` | `ENUM('kill_switch', 'sync_package')` | `NOT NULL` | — | Command action type | [Documented: `07`] |
| `status` | `ENUM('pending', 'delivered', 'executed', 'failed')` | `NOT NULL` | `'pending'` | Command lifecycle state | [Documented: `07`], `delivered` [Proposed] |
| `payload` | `JSON` | `NULL` | `NULL` | Optional signed command metadata | [Proposed] |
| `error_message` | `TEXT` | `NULL` | `NULL` | Failure details when `status = 'failed'` | [Proposed] |
| `sent_at` | `DATETIME(3)` | `NULL` | `NULL` | Initial dispatch attempt timestamp | [Documented: `08`] |
| `delivered_at` | `DATETIME(3)` | `NULL` | `NULL` | Timestamp confirmed received by local system | [Documented: `07`] |
| `executed_at` | `DATETIME(3)` | `NULL` | `NULL` | Timestamp confirmed executed by local system | [Documented: `07`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Record creation time | [Proposed] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | Last update time | [Proposed] |

**Indexes:**
- `PRIMARY KEY (id)`
- `INDEX idx_remote_commands_sub_status (subscription_id, status)` **[Proposed]** (optimizes pending command polling)
- `INDEX idx_remote_commands_created_at (created_at)` **[Proposed]**

---

### 2.5 `subscription_logs`
Audit and event log for admin actions, WAN verification/sync requests, remote command lifecycle events, and rejected requests (`07-remote-commands-and-logs.md`).

| Column | MariaDB Type | Null | Default | Constraints / Keys | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [Proposed] |
| `subscription_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> subscriptions(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [Proposed from `07`] |
| `client_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> clients(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [Proposed from `07`] |
| `package_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> packages(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [Proposed from `07`] |
| `remote_command_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> remote_commands(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [Proposed from `07`] |
| `event_type` | `VARCHAR(100)` | `NOT NULL` | — | e.g., `client.created`, `subscription.renewed`, `api.wan_check.rejected` | [Documented: `07`], format [Proposed] |
| `status` | `ENUM('success', 'rejected', 'failed')` | `NOT NULL` | `'success'` | Outcome of the logged event | [Documented: `07`], enum [Proposed] |
| `message` | `TEXT` | `NULL` | `NULL` | Human-readable summary or rejection reason | [Proposed] |
| `metadata` | `JSON` | `NULL` | `NULL` | Structured context (domain, masked code, old/new package, IP) | [Proposed] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Event timestamp (append-only) | [Proposed] |

**Indexes:**
- `PRIMARY KEY (id)`
- `INDEX idx_logs_subscription_created (subscription_id, created_at)` **[Proposed]**
- `INDEX idx_logs_client_created (client_id, created_at)` **[Proposed]**
- `INDEX idx_logs_command_id (remote_command_id)` **[Proposed]**
- `INDEX idx_logs_event_type_created (event_type, created_at)` **[Proposed]**

---

## 3. Relationships & Cardinality

```
clients (1) ──────────< (N) subscriptions (N) >────────── (1) packages
                                 │ (1)
                                 │
                                 ▼ (N)
                          remote_commands

clients (0..1) ────────< (N) subscription_logs
packages (0..1) ───────< (N) subscription_logs
subscriptions (0..1) ──< (N) subscription_logs
remote_commands (0..1) < (N) subscription_logs
```

| Parent | Child | Cardinality | Foreign Key | On Delete | On Update |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `clients` | `subscriptions` | `1 : N` **[Proposed]** | `subscriptions.client_id` | `RESTRICT` | `CASCADE` |
| `packages` | `subscriptions` | `1 : N` **[Documented]** | `subscriptions.package_id` | `RESTRICT` | `CASCADE` |
| `subscriptions` | `remote_commands` | `1 : N` **[Documented]** | `remote_commands.subscription_id` | `RESTRICT` | `CASCADE` |
| `subscriptions` | `subscription_logs` | `0..1 : N` **[Proposed]** | `subscription_logs.subscription_id` | `SET NULL` | `CASCADE` |
| `clients` | `subscription_logs` | `0..1 : N` **[Proposed]** | `subscription_logs.client_id` | `SET NULL` | `CASCADE` |
| `packages` | `subscription_logs` | `0..1 : N` **[Proposed]** | `subscription_logs.package_id` | `SET NULL` | `CASCADE` |
| `remote_commands` | `subscription_logs` | `0..1 : N` **[Proposed]** | `subscription_logs.remote_command_id` | `SET NULL` | `CASCADE` |

---

## 4. Constraints & Indexes Summary

| Table | Constraint / Index Name | Type | Columns | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `clients` | `idx_clients_status` | Index | `status` | Filter active/suspended clients |
| `clients` | `idx_clients_name` | Index | `name` | Search clients by shop/client name |
| `packages` | `uq_packages_name` | Unique | `name` | Prevent duplicate package names |
| `packages` | `idx_packages_is_active` | Index | `is_active` | Filter available packages |
| `subscriptions` | `uq_subscriptions_domain` | Unique | `domain` | Prevent duplicate domain bindings (`03`) |
| `subscriptions` | `uq_subscriptions_activation_code` | Unique | `activation_code` | Prevent duplicate activation codes (`03`) |
| `subscriptions` | `idx_subscriptions_status_expires_at` | Composite Index | `status, expires_at` | Dashboard/expiration queries |
| `subscriptions` | `idx_subscriptions_device_id` | Index | `device_id` | Lookup by bound device ID |
| `remote_commands` | `idx_remote_commands_sub_status` | Composite Index | `subscription_id, status` | Fetch pending commands for a subscription |
| `remote_commands` | `idx_remote_commands_created_at` | Index | `created_at` | Chronological command listing |
| `subscription_logs` | `idx_logs_subscription_created` | Composite Index | `subscription_id, created_at` | Per-subscription audit trail |
| `subscription_logs` | `idx_logs_client_created` | Composite Index | `client_id, created_at` | Per-client audit trail |
| `subscription_logs` | `idx_logs_command_id` | Index | `remote_command_id` | Command audit lookup |
| `subscription_logs` | `idx_logs_event_type_created` | Composite Index | `event_type, created_at` | Filter logs by event type & date |

---

## 5. Status & Enum Definitions

| Table.Column | Values | Meaning | Source |
| :--- | :--- | :--- | :--- |
| `clients.status` | `active` | Client is active and allowed to operate normally | [Documented: `03`] |
| | `suspended` | Client is suspended by admin | [Documented: `03`] |
| `subscriptions.status` | `active` | Subscription is active (subject to `expires_at`) | [Documented: `02`, `04`] |
| | `expired` | Subscription has passed `expires_at` | [Documented: `02`, `04`] |
| | `suspended` | Subscription manually suspended by admin | [Documented: `02`, `04`] |
| `subscriptions.binding_status` | `unbound` | Not yet bound to a local installation/device | [Proposed from `03`] |
| | `bound` | Bound to a domain/activation code (and `device_id` if used) | [Proposed from `03`] |
| | `mismatch` | Verification failed due to domain/device mismatch | [Proposed from `03`] |
| `remote_commands.command_type` | `kill_switch` | Disable external/WAN access on local system | [Documented: `07`] |
| | `sync_package` | Trigger local system to sync package & subscription data | [Documented: `07`] |
| `remote_commands.status` | `pending` | Created and awaiting delivery (remains `pending` on transient network failure) | [Documented: `07`] |
| | `delivered` | Receipt acknowledged by local system (`delivered_at` set) | [Proposed from `07`] |
| | `executed` | Execution confirmed by local system (`executed_at` set) | [Documented: `07`] |
| | `failed` | Terminal failure (not transient connectivity failure) | [Documented: `07`] |
| `subscription_logs.status` | `success` | Operation or verification succeeded | [Proposed from `07`] |
| | `rejected` | Request rejected (e.g., invalid domain, activation code, or signature) | [Documented: `07`] |
| | `failed` | Operation failed due to system/execution error | [Proposed from `07`] |

---

## 6. Business Rules (From `00`–`08`)

1. **LAN Limit Semantics (`04`):** `packages.max_lan_devices` counts *additional* LAN devices only and excludes the main `localhost` machine.
2. **WAN Independence (`01`, `04`, `08`):** Setting `wan_enabled = false` or suspending/expiring a subscription MUST NOT stop local POS operations.
3. **Unique Binding (`03`):** `domain` and `activation_code` must not be duplicated across subscriptions (pending approval of global vs active-only uniqueness).
4. **Command Retry Semantics (`07`):** Temporary unreachable local installations leave `remote_commands.status` as `pending` so the local system can pull them on next connection. `failed` is reserved for terminal failures.
5. **Separate Command Timestamps (`07`, `08`):** `sent_at`, `delivered_at`, and `executed_at` are tracked independently.
6. **Comprehensive Audit Trail (`07`):** `subscription_logs` must record client/package/subscription mutations, verification/sync requests, remote command lifecycle events, and rejected requests (including requests with invalid domain or activation code).
7. **Append-Only Logs:** `subscription_logs` has no `updated_at` and is intended as an append-only audit log.

---

## 7. Unresolved Decisions Requiring Approval

### 7.1 Primary Key Type (`clients`, `packages`, `subscriptions`, `remote_commands`)
- **Issue:** Primary key type is not specified in `00`–`09`.
- **Alternatives:** (A) `INT UNSIGNED AUTO_INCREMENT` (B) `BIGINT UNSIGNED AUTO_INCREMENT` (C) `CHAR(36)` UUID.
- **Recommended:** **Option A (`INT UNSIGNED AUTO_INCREMENT`)** for business tables, with `BIGINT UNSIGNED` for `subscription_logs.id`.
- **Reason:** Optimal index size and join performance in MariaDB for a single-company admin system, while `BIGINT UNSIGNED` protects `subscription_logs` against high log volume.

### 7.2 Multiple Subscriptions per Client (`clients` ↔ `subscriptions`)
- **Issue:** `03` and `04` refer to "عرض ملف العميل واشتراكاته" (plural) in one place and single subscription in others; exact cardinality is not formally locked.
- **Alternatives:** (A) `1 : N` (a client may have multiple subscriptions, e.g., multiple branches/domains or historical renewals) (B) `1 : 1` (one subscription per client).
- **Recommended:** **Option A (`1 : N`)**.
- **Reason:** Explicitly matches `03-clients-and-installations.md` ("عرض ملف العميل واشتراكاته") and supports multi-branch clients without schema changes.

### 7.3 Domain & Activation Code Uniqueness (`subscriptions`)
- **Issue:** `03` requires preventing duplicate domains and activation codes, but does not specify whether uniqueness is global across all rows or only among active subscriptions.
- **Alternatives:** (A) Global `UNIQUE` constraint on `domain` and `activation_code` (B) Non-unique with application-level check for `status = 'active'` (MariaDB does not support partial unique indexes).
- **Recommended:** **Option A (Global `UNIQUE`)**.
- **Reason:** Enforced directly by MariaDB/Prisma without race conditions; if a client renews, the existing subscription's `expires_at` is updated rather than creating conflicting active/expired rows with the same domain.

### 7.4 `device_id` Constraint (`subscriptions`)
- **Issue:** `03` mentions `device_id` ("عند الحاجة"), without specifying nullability or uniqueness.
- **Alternatives:** (A) `VARCHAR(191) NULL` (non-unique, indexed) (B) `VARCHAR(191) NULL UNIQUE` (C) `NOT NULL`.
- **Recommended:** **Option A (`NULL`, non-unique, indexed)**.
- **Reason:** A subscription is created in the admin panel before the local installation binds to it (`unbound`), and `03` states `device_id` is used "when needed."

### 7.5 Client Contact Fields (`clients`)
- **Issue:** `03` mentions "بيانات التواصل" without specifying exact columns.
- **Alternatives:** (A) Separate `phone` (`VARCHAR(50) NULL`) and `email` (`VARCHAR(191) NULL`) columns (B) Single `contact_info` (`VARCHAR(255) NULL`) column.
- **Recommended:** **Option A (`phone` + `email`)**.
- **Reason:** Cleaner validation, search, and UI rendering in the admin panel.

### 7.6 Periodic Check Interval Unit (`packages`)
- **Issue:** `04` specifies "مدة الفحص الدوري" without specifying the time unit.
- **Alternatives:** (A) `check_interval_minutes` (`INT UNSIGNED`) (B) `check_interval_seconds` (`INT UNSIGNED`).
- **Recommended:** **Option A (`check_interval_minutes`, default `60`)**.
- **Reason:** Periodic WAN checks are coarse-grained (minutes/hours), making minutes intuitive for admins and API payloads.

### 7.7 Package Name Uniqueness (`packages`)
- **Issue:** `04` does not state whether `packages.name` must be unique.
- **Alternatives:** (A) `UNIQUE` on `name` (B) Non-unique `name`.
- **Recommended:** **Option A (`UNIQUE`)**.
- **Reason:** Prevents ambiguous duplicate package names in admin dropdowns and logs.

### 7.8 Remote Command `delivered` Status (`remote_commands`)
- **Issue:** `07` explicitly names statuses `pending`, `executed`, `failed` and timestamps `delivered_at`, `executed_at`, leaving ambiguous whether `delivered` is an intermediate `status` enum value.
- **Alternatives:** (A) Include `delivered` in `status` (`pending` → `delivered` → `executed` / `failed`) (B) Keep `status` as `pending` / `executed` / `failed` and infer delivery from `delivered_at IS NOT NULL`.
- **Recommended:** **Option A (`pending`, `delivered`, `executed`, `failed`)**.
- **Reason:** Makes admin UI filtering and state transitions explicit and matches the two-step confirmation flow (`تأكيد استلام الأمر` then `تأكيد تنفيذ الأمر` in `endpoints/README.md`).

### 7.9 Nullable Foreign Keys in `subscription_logs`
- **Issue:** `07` requires logging client/package/subscription/command events AND rejected requests with unknown/mismatched domain or activation code, without defining FK structure.
- **Alternatives:** (A) Nullable FKs (`subscription_id`, `client_id`, `package_id`, `remote_command_id`) on `subscription_logs` (B) Only `subscription_id` nullable FK, storing other IDs inside `metadata` JSON.
- **Recommended:** **Option A (Nullable FKs for all 4 entities)**.
- **Reason:** Enables fast indexed relational queries per client, package, subscription, or command while still allowing logs for rejected requests where no valid subscription exists.

### 7.10 Foreign Key Deletion Behavior (`ON DELETE`)
- **Issue:** Deletion rules are not specified in `00`–`09`.
- **Alternatives:** (A) `RESTRICT` on `clients`→`subscriptions`, `packages`→`subscriptions`, `subscriptions`→`remote_commands`, and `SET NULL` on `subscription_logs` FKs (B) `CASCADE` deletes across all child tables.
- **Recommended:** **Option A (`RESTRICT` on core tables, `SET NULL` on logs)**.
- **Reason:** Prevents accidental deletion of clients/packages with active subscriptions or command history, and preserves audit logs even if a parent record is ever removed.

### 7.11 Package Change Mid-Subscription (`04-packages-and-subscriptions.md`)
- **Issue:** `04` (line 32) explicitly defers how mid-subscription package changes are handled ("تُحسم آلية التعامل مع تغيير الباقة أثناء سريان الاشتراك في التصميم التفصيلي قبل البرمجة").
- **Impact on Schema:** Updating `subscriptions.package_id` in-place + logging `old_package_id` / `new_package_id` in `subscription_logs.metadata` requires no extra table. If prorated billing or versioned snapshots were ever wanted, it would be out of Phase 1 scope (`00`).
- **Recommended:** Update `subscriptions.package_id` directly and record the change in `subscription_logs` (with `metadata`).

---

## 8. Final Approval Checklist

Before implementing `backend/prisma/schema.prisma` and creating the first Prisma migration:

- [ ] Confirm the 5-table scope (`clients`, `packages`, `subscriptions`, `remote_commands`, `subscription_logs`) with no extra tables.
- [ ] Approve Primary Key types (`INT UNSIGNED` for core tables, `BIGINT UNSIGNED` for `subscription_logs`).
- [ ] Approve `clients` contact columns (`phone` + `email` vs single `contact_info`).
- [ ] Approve `packages.name` uniqueness and `check_interval_minutes` unit.
- [ ] Approve `1 : N` cardinality for `clients` → `subscriptions`.
- [ ] Approve global `UNIQUE` on `subscriptions.domain` and `subscriptions.activation_code`, and nullable non-unique `device_id`.
- [ ] Approve `subscriptions.status` and `subscriptions.binding_status` enum values.
- [ ] Approve `remote_commands.status` enum (`pending`, `delivered`, `executed`, `failed`).
- [ ] Approve `subscription_logs` nullable FKs (`subscription_id`, `client_id`, `package_id`, `remote_command_id`).
- [ ] Approve `ON DELETE RESTRICT` for core relations and `ON DELETE SET NULL` for `subscription_logs`.
- [ ] Confirm mid-subscription package change is handled by updating `subscriptions.package_id` + logging in `subscription_logs`.

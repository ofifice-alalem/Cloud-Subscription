# Cloud Database Schema Specification (Updated Proposal — Pending Final Approval)

> **Status:** Updated Draft Proposal (Pending Final Approval)  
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

### 1.2 Core Domain Model (Confirmed by Project Owner)
- Each client owns **independent service configurations** in `packages` (no shared global package templates across clients). Modifying one client's `packages` settings never affects any other client.
- Each local POS installation has a single `device_id`, an `activation_code` derived from that `device_id` (unique per installation), and a `domain` used when WAN access is enabled.
- Therefore, **one local installation = one `subscriptions` row**, linked to **one client-owned `packages` row** that holds both LAN settings (`lan_enabled`, `max_lan_devices`) and WAN settings (`wan_enabled`, `check_interval_minutes`).
- **LAN Device Counting Rule (Confirmed):** `max_lan_devices` counts **additional** LAN devices only, excluding the primary `localhost` machine (`04-packages-and-subscriptions.md`).

### 1.3 Out-of-Scope (Explicitly Excluded)
- **Local System Tables:** `lan_devices`, `lan_device_role`, and `remote_subscriptions` belong exclusively to the local POS system (`Perfumes_v2`) and MUST NOT be created in the cloud database.
- **Excluded Modules (`00-scope-and-goals.md`):** No payment gateways, invoices, accounting tables, customer self-service portals, or end-customer accounts.
- **Admin Authentication Tables:** Mentioned as a separate future step (Step 3 in `09-implementation-roadmap.md`); excluded from this schema task.
- **Infrastructure Constraints (`GEMINI.md`):** MariaDB only (`mysql` Prisma provider). No PostgreSQL, Redis, Docker, or microservices.

### 1.4 Timestamp & Naming Conventions
- **Table & Column Naming:** `snake_case` in MariaDB (`@@map` / `@map` in Prisma).
- **Timestamps:** All timestamps stored in UTC using `DATETIME(3)` for millisecond precision and Prisma `@default(now())` / `@updatedAt` compatibility.
- **Primary Keys:** `INT UNSIGNED AUTO_INCREMENT` for `clients`, `packages`, `subscriptions`, `remote_commands`; `BIGINT UNSIGNED AUTO_INCREMENT` for `subscription_logs`.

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
- `INDEX idx_clients_status (status)`
- `INDEX idx_clients_name (name)`

---

### 2.2 `packages`
Stores **client-owned** service configurations (LAN & WAN capabilities, additional LAN device limits, and periodic check interval).

| Column | MariaDB Type | Null | Default | Constraints / Keys | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [Proposed] |
| `client_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK -> clients(id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [Confirmed Model] |
| `name` | `VARCHAR(191)` | `NOT NULL` | — | Per-client service/plan label (`UNIQUE (client_id, name)`) | [Documented: `04`], scoped [Confirmed] |
| `lan_enabled` | `BOOLEAN` (`TINYINT(1)`) | `NOT NULL` | `1` (`true`) | Whether LAN service is enabled | [Confirmed Model] |
| `max_lan_devices` | `INT UNSIGNED` | `NOT NULL` | `0` | Additional LAN devices excluding `localhost` | [Documented: `04`, Confirmed] |
| `wan_enabled` | `BOOLEAN` (`TINYINT(1)`) | `NOT NULL` | `0` (`false`) | Whether WAN internet access is enabled | [Documented: `04`] |
| `check_interval_minutes` | `INT UNSIGNED` | `NOT NULL` | `60` | Periodic cloud check interval (minutes) | [Documented: `04`], unit [Proposed] |
| `is_active` | `BOOLEAN` (`TINYINT(1)`) | `NOT NULL` | `1` (`true`) | Available for active/new subscriptions | [Documented: `04`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Record creation time | [Proposed] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | Last update time | [Proposed] |

**Indexes & Keys:**
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_packages_id_client (id, client_id)` *(supports composite FK from `subscriptions` to enforce client isolation)*
- `UNIQUE KEY uq_packages_client_name (client_id, name)` *(prevents duplicate names within the same client while allowing identical names across different clients)*
- `INDEX idx_packages_client_id (client_id)`
- `INDEX idx_packages_is_active (is_active)`

---

### 2.3 `subscriptions`
Links a `client` and their own `package` configuration with installation binding credentials (`domain`, `activation_code`, `device_id`), lifecycle status, expiration, and last verification timestamp (`03`, `04`, `05`).

| Column | MariaDB Type | Null | Default | Constraints / Keys | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [Proposed] |
| `client_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK -> clients(id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [Documented: `04`] |
| `package_id` | `INT UNSIGNED` | `NOT NULL` | — | `FK (package_id, client_id) -> packages(id, client_id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`) | [Confirmed Model] |
| `domain` | `VARCHAR(255)` | `NOT NULL` | — | `UNIQUE` (`uq_subscriptions_domain`) | [Documented: `03`, `04`] |
| `activation_code` | `VARCHAR(128)` | `NOT NULL` | — | `UNIQUE` (`uq_subscriptions_activation_code`) | [Documented: `03`, `04`, Confirmed] |
| `device_id` | `VARCHAR(191)` | `NULL` | `NULL` | `UNIQUE` (`uq_subscriptions_device_id`); multiple `NULL`s allowed in MariaDB | [Documented: `03`, Confirmed] |
| `binding_status` | `ENUM('unbound', 'bound', 'mismatch')` | `NOT NULL` | `'unbound'` | Installation binding state | [Documented: `03`], enum [Proposed] |
| `status` | `ENUM('active', 'expired', 'suspended')` | `NOT NULL` | `'active'` | Subscription lifecycle state | [Documented: `02`, `04`], enum [Proposed] |
| `starts_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Subscription start date | [Proposed] |
| `expires_at` | `DATETIME(3)` | `NOT NULL` | — | Subscription expiration date | [Documented: `04`] |
| `last_verified_at` | `DATETIME(3)` | `NULL` | `NULL` | Last known successful WAN check/sync | [Documented: `04`] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Record creation time | [Proposed] |
| `updated_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | Last update time | [Proposed] |

**Indexes:**
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_subscriptions_domain (domain)`
- `UNIQUE KEY uq_subscriptions_activation_code (activation_code)`
- `UNIQUE KEY uq_subscriptions_device_id (device_id)`
- `INDEX idx_subscriptions_client_id (client_id)`
- `INDEX idx_subscriptions_package_client (package_id, client_id)`
- `INDEX idx_subscriptions_status_expires_at (status, expires_at)`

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
- `INDEX idx_remote_commands_sub_status (subscription_id, status)` *(optimizes pending command polling)*
- `INDEX idx_remote_commands_created_at (created_at)`

---

### 2.5 `subscription_logs`
Append-only audit and event log for admin actions, WAN verification/sync requests, service setting changes (old/new values in `metadata`), remote command lifecycle events, and rejected requests (`07-remote-commands-and-logs.md`).

| Column | MariaDB Type | Null | Default | Constraints / Keys | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `AUTO_INCREMENT` | `PRIMARY KEY` | [Proposed] |
| `subscription_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> subscriptions(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [Proposed from `07`] |
| `client_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> clients(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [Proposed from `07`] |
| `package_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> packages(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [Proposed from `07`] |
| `remote_command_id` | `INT UNSIGNED` | `NULL` | `NULL` | `FK -> remote_commands(id)` (`ON DELETE SET NULL ON UPDATE CASCADE`) | [Proposed from `07`] |
| `event_type` | `VARCHAR(100)` | `NOT NULL` | — | e.g., `client.created`, `package.updated`, `api.wan_check.rejected`, `command.executed` | [Documented: `07`], format [Proposed] |
| `status` | `ENUM('success', 'rejected', 'failed')` | `NOT NULL` | **None** *(must be explicitly provided)* | Outcome of the logged event | [Documented: `07`], no default [Confirmed] |
| `message` | `TEXT` | `NULL` | `NULL` | Human-readable summary or rejection reason | [Proposed] |
| `metadata` | `JSON` | `NULL` | `NULL` | Structured context (domain, masked code, old/new values, IP) | [Proposed] |
| `created_at` | `DATETIME(3)` | `NOT NULL` | `CURRENT_TIMESTAMP(3)` | Event timestamp (append-only) | [Proposed] |

**Indexes:**
- `PRIMARY KEY (id)`
- `INDEX idx_logs_subscription_created (subscription_id, created_at)`
- `INDEX idx_logs_client_created (client_id, created_at)`
- `INDEX idx_logs_package_created (package_id, created_at)`
- `INDEX idx_logs_command_id (remote_command_id)`
- `INDEX idx_logs_event_type_created (event_type, created_at)`

---

## 3. Relationships & Cardinality

```
clients (1) ──────────< (N) packages
   │ (1)                       │ (1)
   │                           │
   └──────< (N) subscriptions >┘  (enforced by composite FK: (package_id, client_id))
                     │ (1)
                     ▼ (N)
              remote_commands

clients (0..1) ────────< (N) subscription_logs
packages (0..1) ───────< (N) subscription_logs
subscriptions (0..1) ──< (N) subscription_logs
remote_commands (0..1) < (N) subscription_logs
```

| Parent | Child | Cardinality | Foreign Key | On Delete | On Update |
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

## 4. Constraints & Indexes Summary

| Table | Constraint / Index Name | Type | Columns | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `clients` | `idx_clients_status` | Index | `status` | Filter active/suspended clients |
| `clients` | `idx_clients_name` | Index | `name` | Search clients by shop/client name |
| `packages` | `uq_packages_id_client` | Unique | `id, client_id` | Target for composite FK on `subscriptions` |
| `packages` | `uq_packages_client_name` | Unique | `client_id, name` | Prevent duplicate service names per client |
| `packages` | `idx_packages_client_id` | Index | `client_id` | List all service configs for a client |
| `packages` | `idx_packages_is_active` | Index | `is_active` | Filter active service configs |
| `subscriptions` | `uq_subscriptions_domain` | Unique | `domain` | Prevent duplicate domain bindings (`03`) |
| `subscriptions` | `uq_subscriptions_activation_code` | Unique | `activation_code` | Prevent duplicate activation codes (`03`) |
| `subscriptions` | `uq_subscriptions_device_id` | Unique | `device_id` | Prevent duplicate bound `device_id` across installations (allows multiple `NULL`s) |
| `subscriptions` | `idx_subscriptions_client_id` | Index | `client_id` | List all subscriptions for a client |
| `subscriptions` | `idx_subscriptions_package_client` | Index | `package_id, client_id` | Composite FK index |
| `subscriptions` | `idx_subscriptions_status_expires_at` | Composite Index | `status, expires_at` | Dashboard/expiration queries |
| `remote_commands` | `idx_remote_commands_sub_status` | Composite Index | `subscription_id, status` | Fetch pending commands for a subscription |
| `remote_commands` | `idx_remote_commands_created_at` | Index | `created_at` | Chronological command listing |
| `subscription_logs` | `idx_logs_subscription_created` | Composite Index | `subscription_id, created_at` | Per-subscription audit trail |
| `subscription_logs` | `idx_logs_client_created` | Composite Index | `client_id, created_at` | Per-client audit trail |
| `subscription_logs` | `idx_logs_package_created` | Composite Index | `package_id, created_at` | Per-package change audit trail |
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
| | `bound` | Bound to a domain/activation code (and `device_id`) | [Proposed from `03`] |
| | `mismatch` | Verification failed due to domain/device/code mismatch | [Proposed from `03`] |
| `remote_commands.command_type` | `kill_switch` | Disable external/WAN access on local system | [Documented: `07`] |
| | `sync_package` | Trigger local system to sync package & subscription data | [Documented: `07`] |
| `remote_commands.status` | `pending` | Created and awaiting delivery (remains `pending` on transient network failure) | [Documented: `07`] |
| | `delivered` | Receipt acknowledged by local system (`delivered_at` set) | [Proposed from `07`] |
| | `executed` | Execution confirmed by local system (`executed_at` set) | [Documented: `07`] |
| | `failed` | Terminal failure (not transient connectivity failure) | [Documented: `07`] |
| `subscription_logs.status` | `success` | Operation or verification succeeded | [Documented: `07`] |
| | `rejected` | Request rejected (e.g., invalid domain, activation code, or signature) | [Documented: `07`] |
| | `failed` | Operation failed due to system/execution error | [Documented: `07`] |

---

## 6. Business Rules

1. **Per-Client Service Isolation (Confirmed):** `packages` rows belong to a specific `client_id`, and `subscriptions` enforces `(package_id, client_id)` via a composite FK. Changing one client's service limits (`max_lan_devices`, `wan_enabled`, etc.) cannot affect any other client.
2. **LAN Limit Semantics (Confirmed):** `packages.max_lan_devices` counts **additional** LAN devices only and excludes the primary `localhost` machine.
3. **WAN Independence (`01`, `04`, `08`):** Setting `wan_enabled = false` or suspending/expiring a subscription MUST NOT stop local POS operations.
4. **Unique Installation Identity (Confirmed):** `activation_code` (derived from `device_id`), `domain`, and `device_id` (when non-null) are globally unique across `subscriptions`.
5. **Command Retry Semantics (`07`):** Temporary unreachable local installations leave `remote_commands.status` as `pending` so the local system can pull them on next connection. `failed` is reserved for terminal failures.
6. **Separate Command Timestamps (`07`, `08`):** `sent_at`, `delivered_at`, and `executed_at` are tracked independently.
7. **Explicit Log Status & Append-Only Audit (`07`):** `subscription_logs` has no `updated_at` and no default on `status`; callers must explicitly record `success`, `rejected`, or `failed`, along with old/new values in `metadata` for service updates.

---

## 7. Remaining / Confirmed Decisions Summary

| # | Decision | Status | Chosen Specification |
| :---: | :--- | :--- | :--- |
| 7.1 | Primary Key Types | Proposed | `INT UNSIGNED` for core tables; `BIGINT UNSIGNED` for `subscription_logs` |
| 7.2 | Client → Subscriptions Cardinality | Confirmed | `1 : N` (supports multiple branches/installations per client) |
| 7.3 | Package Ownership & Isolation | Confirmed | `packages.client_id` + composite FK `(package_id, client_id)` on `subscriptions` |
| 7.4 | `packages.name` Uniqueness | Confirmed | Per-client unique `UNIQUE (client_id, name)` |
| 7.5 | `max_lan_devices` Counting Rule | Confirmed | Additional LAN devices excluding `localhost` |
| 7.6 | `domain`, `activation_code`, `device_id` Uniqueness | Confirmed | Global `UNIQUE` on all three (`device_id` nullable, allowing multiple `NULL`s in MariaDB) |
| 7.7 | `clients` Contact Fields | Proposed | Separate `phone` (`VARCHAR(50)`) and `email` (`VARCHAR(191)`) |
| 7.8 | Check Interval Unit | Proposed | `check_interval_minutes` (`INT UNSIGNED`, default `60`) |
| 7.9 | `remote_commands.status` `delivered` State | Proposed | `ENUM('pending', 'delivered', 'executed', 'failed')` |
| 7.10 | `subscription_logs` Nullable FKs & No Default Status | Confirmed | Nullable FKs (`subscription_id`, `client_id`, `package_id`, `remote_command_id`); `status` has no default |
| 7.11 | Foreign Key `ON DELETE` Behavior | Proposed | `RESTRICT` on core tables; `SET NULL` on `subscription_logs` |

---

## 8. Final Approval Checklist

Before implementing `backend/prisma/schema.prisma` and creating the first Prisma migration:

- [ ] Confirm the 5-table scope (`clients`, `packages`, `subscriptions`, `remote_commands`, `subscription_logs`) with no extra tables.
- [ ] Approve client-owned `packages` (`client_id` + `lan_enabled` + `max_lan_devices` + `wan_enabled`) and composite FK `(package_id, client_id)` on `subscriptions`.
- [ ] Approve `UNIQUE (client_id, name)` on `packages`.
- [ ] Approve global `UNIQUE` on `subscriptions.domain`, `subscriptions.activation_code`, and nullable `subscriptions.device_id`.
- [ ] Approve `INT UNSIGNED` PKs (and `BIGINT UNSIGNED` for `subscription_logs`).
- [ ] Approve `clients` contact columns (`phone` + `email`) and `check_interval_minutes` unit.
- [ ] Approve `remote_commands.status` enum (`pending`, `delivered`, `executed`, `failed`).
- [ ] Approve `subscription_logs` nullable FKs and explicit `status` (no default).
- [ ] Approve `ON DELETE RESTRICT` for core relations and `ON DELETE SET NULL` for `subscription_logs`.

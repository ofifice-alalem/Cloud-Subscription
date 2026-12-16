# Remote Commands & Local Integration Protocol Specification (Cloud ↔ Local)

> **Status:** Official Protocol Specification (Pending Implementation)  
> **Scope:** Cloud Subscription System ↔ Local POS System (`Perfumes_v2`)  
> **Transport:** HTTPS (`TLS 1.2+`) with Pull-Based Requests  
> **Database Compatibility:** `subscriptions`, `packages`, `remote_commands`, & `subscription_logs` in `backend/prisma/schema.prisma`

---

## 1. Architecture Overview

Because the Cloud Subscription System runs on shared hosting (Libyan Spider / Rodan) and client shops may experience intermittent internet connectivity, **Cloud ↔ Local communication uses HTTPS Pull-Based Requests**:

1. **Cloud Side (Authoritative):**
   - Stores client, package, subscription, remote command, and audit log state in MariaDB.
   - Automatically enqueues `sync_package` or `kill_switch` commands in `remote_commands` whenever relevant subscription/client changes occur, or when an admin issues a manual command.
   - Signs every sync response, WAN check response, and outgoing command with the Cloud **Private Key** (`Ed25519`).
2. **Local System Side (`Perfumes_v2`):**
   - Connects on initial activation (button press) to pull subscription/package settings.
   - Verifies WAN access periodically when external requests arrive via the shop's Cloudflare Tunnel domain.
   - Polls for pending/delivered commands, verifies signatures with the embedded **Public Key**, durably persists and executes commands idempotently, and reports `delivered` and `executed`/`failed` acknowledgments.
   - Continues normal local POS operations if the Cloud is temporarily unreachable (`01-system-architecture.md`, `04-packages-and-subscriptions.md`).

---

## 2. Quick Reference: All 3 Scenarios & Exact JSON Shapes

> **Developer Shortcut:** Every scenario below explicitly defines **who sends**, **who receives**, **who consumes the response**, **valid responses**, and **every error/rejection case** for that scenario.

### Common Request Headers (Required on ALL `/api/local/*` Calls)
```http
X-Domain: shop1.example.com
X-Activation-Code: ACT-SHOP1-9F3A
X-Device-Id: DEV-POS-001
Content-Type: application/json
```

---

### Scenario 1: Initial Activation & Package Sync (Button Press)
- **Trigger:** Shop admin installs Local System + Cloudflare Tunnel, links domain, and clicks **Activate / Sync**.
- **Request Sender:** Local System (`Perfumes_v2`)
- **Request Receiver:** Cloud Subscription (`POST /api/local/subscription/sync`)
- **Response Consumer & Action:** **Local System** verifies `signature` and `serverTime`, then saves `lan`, `wan`, `status`, `expiresAt`, and `nextCheckAt` locally. *(Cloud also binds `deviceId` if `unbound`.)*

#### 1A. Request
- **Endpoint:** `POST /api/local/subscription/sync`
- **Body:** `{}`

#### 1B. Valid Response (`200 OK`)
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

#### 1C. Error Cases for Scenario 1
- **Wrong Domain or Activation Code (`401 Unauthorized`):**
```json
{
  "status": "error",
  "errorCode": "INVALID_CREDENTIALS",
  "message": "Invalid domain or activation code"
}
```
- **Different Device Already Bound (`403 Forbidden`):**
```json
{
  "status": "error",
  "errorCode": "DEVICE_MISMATCH",
  "message": "Device ID does not match the bound subscription"
}
```
- **Missing Required Headers (`400 Bad Request`):**
```json
{
  "status": "error",
  "errorCode": "VALIDATION_ERROR",
  "message": "X-Domain, X-Activation-Code, and X-Device-Id headers are required"
}
```

---

### Scenario 2: Periodic WAN Access Check (`WAN Check`)
- **Trigger:** A remote user sends a request through the shop's Cloudflare Tunnel domain; Local System checks if WAN access is allowed for the current `checkIntervalMinutes` window.
- **Request Sender:** Local System (`Perfumes_v2`)
- **Request Receiver:** Cloud Subscription (`POST /api/local/wan-check`)
- **Response Consumer & Action:** **Local System** verifies `signature` and `serverTime`.
  - If `allowed: true`: caches `validUntil` locally and serves WAN requests until `validUntil`. If `pendingCommandsCount > 0`, immediately runs **Scenario 3**.
  - If `allowed: false`: blocks external WAN requests (while keeping local LAN POS running).

#### 2A. Request
- **Endpoint:** `POST /api/local/wan-check`
- **Body:** `{}`

#### 2B. Allowed Response (`200 OK`)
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

#### 2C. Denied Response (`200 OK` — signed denial)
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
*(Possible `reason` values when `allowed: false`: `WAN_DISABLED`, `SUBSCRIPTION_EXPIRED`, `SUBSCRIPTION_SUSPENDED`, `CLIENT_SUSPENDED`.)*

#### 2D. Error Cases for Scenario 2
- `401 INVALID_CREDENTIALS`, `403 DEVICE_MISMATCH`, `400 VALIDATION_ERROR` (same JSON format as Scenario 1C).
- On network error / `5xx`: Local System uses cached `validUntil` if still valid, and never blocks local LAN POS.

---

### Scenario 3: Remote Commands Lifecycle (e.g. Extending Expiration from Dec 2026 to May 2027)
- **Trigger:** Admin updates subscription/client in Cloud (e.g., extends `expiresAt` from `2026-12-31` to `2027-05-31`, updates `maxLanDevices`, toggles `wanEnabled`, reactivates a suspended client, or issues `kill_switch`).
- **Command Sender (Originator):** Cloud Subscription (creates command in `remote_commands`; delivers it when Local polls)
- **Command Receiver:** Local System (`Perfumes_v2`)
- **Result Consumer & Action:** **Cloud Subscription** receives `delivered` and `executed`/`failed` acknowledgments, updates `remote_commands` timestamps/status, and logs to `subscription_logs`.

#### 3A. Poll Pending Commands (Cloud → Local)
- **Endpoint:** `GET /api/local/commands/pending`
- **Response (`200 OK`):**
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
*(Returns `"commands": []` when empty. Auth failures return `401` or `403`.)*

#### 3B. Acknowledge Delivery (Local → Cloud: `pending` → `delivered`)
- **Sender:** Local System | **Receiver & Consumer:** Cloud Subscription
- **Endpoint:** `POST /api/local/commands/:commandId/delivered`
- **Request Body:** `{ "receivedAt": "2026-12-16T13:00:03.000Z" }`
- **Response (`200 OK`):**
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
- **Error:** `404 COMMAND_NOT_FOUND` if `commandId` does not exist or belongs to another subscription.

#### 3C. Report Execution Outcome (Local → Cloud: `delivered` → `executed` | `failed`)
- **Sender:** Local System | **Receiver & Consumer:** Cloud Subscription
- **Endpoint:** `POST /api/local/commands/:commandId/executed`
- **Request Body (Success):**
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
- **Request Body (Failure):**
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
- **Response (`200 OK`):**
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
- **Errors for 3C:** `400 VALIDATION_ERROR`, `404 COMMAND_NOT_FOUND`, `409 COMMAND_ALREADY_FINALIZED`.

---

## 3. Authentication, Device Binding & Safe Credential Rotation

### 3.1 Authentication Headers
Every request from the Local System to `/api/local/*` MUST include `X-Domain`, `X-Activation-Code`, and `X-Device-Id` (never passed in URL query strings).

### 3.2 Server-Side Verification & Binding Rules
1. Look up `Subscription` by `domain` AND `activationCode`. If not found: log `api.local.auth_rejected` (`status: 'rejected'`, masked `activationCode` in `metadata`) and return `401 INVALID_CREDENTIALS`.
2. If `client.status === 'suspended'`, authentication still succeeds so `wan-check` returns `allowed: false` (`CLIENT_SUSPENDED`) and pending `kill_switch` / `sync_package` commands can be delivered.
3. Check `deviceId`:
   - `subscription.deviceId === null` (`unbound`): bind `deviceId = X-Device-Id`, set `bindingStatus = 'bound'`, log `subscription.device_bound`.
   - `subscription.deviceId === X-Device-Id`: valid match; update `lastVerifiedAt = now()`.
   - `subscription.deviceId !== X-Device-Id`: reject with `403 DEVICE_MISMATCH`, log `api.local.device_mismatch` (`status: 'rejected'`), return no data or commands.

### 3.3 Safe Credential Rotation (`domain` or `activationCode` Changes)
Because `subscriptions` currently stores a single `domain` and `activation_code` column (`@unique`), overwriting them immediately invalidates the old credentials held by the Local System:
- **Behavior with Current Schema (Manual Re-Activation):**
  1. Updating `domain` or `activationCode` in the Cloud resets `bindingStatus = 'unbound'` (and clears `deviceId = null` if `activationCode` changed) and logs `subscription.credentials_rotated` in `subscription_logs`.
  2. The technician/admin enters the new `domain` / `activationCode` in the Local System and clicks the **Sync/Activate** button (`POST /api/local/subscription/sync`), which re-binds `deviceId` cleanly without database conflicts.
- **Zero-Touch Automated Rotation (Documented Schema Limitation):**
  - Automatic over-the-air credential rotation without manual re-entry on the Local System is **not supported** by the current schema because `subscriptions` has no `previous_domain` / `previous_activation_code` / `rotation_grace_until` columns. If zero-touch rotation is required later, a dedicated migration adding those grace-period columns must be approved first.

---

## 4. Command Types, Ordering & Client Reactivation

### 4.1 `sync_package` vs `kill_switch`
- **`sync_package`:** Carries the **complete** configuration snapshot (`subscriptionId`, `clientId`, `status`, `startsAt`, `expiresAt`, `lan`, `wan`). Disabling `lan.enabled` or `wan.enabled` independently uses `sync_package`.
- **`kill_switch`:** Explicitly disables the **entire** local subscription immediately (e.g., client/subscription suspension or emergency termination).

### 4.2 Command Ordering & Interaction Rules
1. **Strict Ascending Order:** `GET /api/local/commands/pending` returns commands ordered by `id ASC` (monotonically increasing `commandId`). The Local System MUST process commands in ascending `commandId` order.
2. **Multiple Pending `sync_package` Commands:**
   - **Cloud Deduplication:** When creating a new `sync_package` command while an earlier `sync_package` for the same `subscriptionId` is still `pending` with `sentAt === null`, the Cloud updates the existing un-sent `pending` command's `payload` (or supersedes it) so outdated un-sent configs are not queued.
   - **Local Monotonic Guard:** The Local System persists `lastAppliedConfigCommandId`. Any `sync_package` with `commandId < lastAppliedConfigCommandId` MUST be ignored (and acknowledged as `executed`) so an older config can NEVER overwrite a newer one.
3. **Interaction Between `sync_package` and `kill_switch`:**
   - Commands take effect in `commandId` order. A `kill_switch` with `commandId > sync.commandId` disables the local subscription. A subsequent `sync_package` with `status: 'active'` and `commandId > kill.commandId` (issued upon reactivation) restores normal active operation.

### 4.3 Client & Subscription Reactivation
- When a suspended client (`clients.status`: `'suspended' → 'active'`) is reactivated:
  - If the client has a subscription and `subscriptions.status === 'active'`, the Cloud **MUST** automatically generate a `sync_package` command containing the full active configuration (`status: 'active'`, `lan`, `wan`, `startsAt`, `expiresAt`).
  - If `subscriptions.status` is still `'suspended'` or `'expired'`, reactivating the client alone does NOT activate the subscription (`sync_package` reflects `subscriptions.status`).
- When a suspended subscription (`subscriptions.status`: `'suspended' → 'active'`) is reactivated (for an active client), the Cloud automatically generates a `sync_package` command with `status: 'active'`.

---

## 5. Digital Signature Specification

### 5.1 Algorithm & Key Coverage
- **Algorithm:** `Ed25519` (64-byte signature, Base64-encoded).
- **Covered Fields:** Both `algorithm` (`"Ed25519"`) and `keyId` (e.g. `"k1"`) **ARE included inside the signed canonical object** to prevent algorithm-confusion and key-substitution attacks.

### 5.2 Exact Canonical Serialization Format (RFC 8785 — JCS)
Both Cloud and Local System MUST use **RFC 8785 (JSON Canonicalization Scheme — JCS)** to produce byte-for-byte identical UTF-8 output across runtimes:
1. **Encoding:** Compact UTF-8 JSON (no whitespace/newlines) per RFC 8785.
2. **Key Ordering:** Lexicographical sorting of object keys at every nesting level (UTF-16 code unit order per RFC 8785); array element order is preserved.
3. **Null & Undefined:** Explicit `null` fields MUST be serialized as `null` (e.g. `"expiresAt":null`); `undefined` fields MUST be omitted before canonicalization.
4. **Dates & Numbers:** UTC ISO-8601 millisecond format (`YYYY-MM-DDTHH:mm:ss.sssZ`) for dates; RFC 8785 / ES6 number serialization for finite numbers.

### 5.3 Signed Responses & Acknowledgments
- **Signed by Cloud:**
  - `POST /api/local/subscription/sync` (`200 OK`): signs `{ algorithm, data, endpoint: "/api/local/subscription/sync", keyId, nextCheckAt, serverTime }`.
  - `POST /api/local/wan-check` (`200 OK`, both `allowed: true` and `allowed: false`): signs `{ algorithm, data, endpoint: "/api/local/wan-check", keyId, nextCheckAt, serverTime }`.
  - Each command item in `GET /api/local/commands/pending`: signs `{ algorithm, commandId, createdAt, keyId, payload, serverTime, subscriptionId, type }`.
- **Unsigned:** `POST /delivered` and `POST /executed` responses and `4xx`/`5xx` error responses are **not signed** (secured by HTTPS + headers). Local System MUST reject any `sync`, `wan-check`, or command whose signature verification fails.

### 5.4 Key Rotation & Anti-Replay
- **Two-Phase Public/Private Key Rotation:** Local System maintains a `keyId -> publicKey` map (e.g. `k1`, `k2`). The Cloud MUST NOT switch active signing to `k2` until existing Local Systems already trust `k2` — either via (a) pre-distributing `k2` in a Local System update before Cloud cutover, or (b) delivering `k2` in a signed rotation payload signed by the currently trusted `k1`. During the transition window, both `k1` and `k2` remain valid in the Local System.
- **Clock-Rollback & Replay Protection:**
  - Local System persists `lastTrustedServerTime = max(lastTrustedServerTime, serverTime)` and `lastAppliedConfigTimestamp` (the Cloud-signed `serverTime` of the most recently applied configuration from either `/subscription/sync` or a `sync_package` / `kill_switch` command).
  - Reject any response with `serverTime < lastTrustedServerTime - 60s` (`60s` tolerates minor network/load-balancer jitter), and detect OS clock rollback if `localNow < lastTrustedServerTime`.
  - **Sync Response Freshness Rule:** A `/subscription/sync` response MUST ONLY be applied if `response.serverTime >= lastAppliedConfigTimestamp`; any stale/replayed sync response with `response.serverTime < lastAppliedConfigTimestamp` MUST be ignored so it can never overwrite newer local configuration (preserving offline-first operation). On acceptance, update `lastAppliedConfigTimestamp = response.serverTime`.
  - Replay within the `60s` window cannot cause duplicate effects because: (1) commands are deduplicated by `commandId` in `executed_commands` and `lastAppliedConfigCommandId`, and (2) `sync` / `wan-check` responses are bound to direct HTTPS request/response pairs and gated by `lastAppliedConfigTimestamp`.

---

## 6. Reliable Command Execution & Local Persistence

### 6.1 Exact Execution Sequence (Local System)
1. **Verify:** Validate `signature` (RFC 8785 JCS + `Ed25519`) and `serverTime` before any local state mutation.
2. **Deduplicate & Resume (`commandId` Primary Key):** Check durable local store (`executed_commands` keyed by unique `commandId`):
   - If `localStatus` is `executed` or `failed`: **never re-execute**; immediately re-send `POST /delivered` (if needed) + `POST /executed` with the stored result.
   - If `localStatus` is `queued` or `processing`: **do not insert a second record**; resume processing from the existing record.
3. **Persist Durably Before Execution:** Insert `{ commandId, type, payload, localStatus: 'queued', syncedToCloud: false }` into durable local storage (idempotent `INSERT OR IGNORE` / upsert by `commandId`).
4. **Acknowledge Delivery:** Call `POST /api/local/commands/:commandId/delivered`. (If this HTTP call fails transiently, proceed/retry safely because step 3 persisted the command.)
5. **Execute Atomically (Separate Success vs Failure Transactions):**
   - **On Success:** Inside a single local DB transaction, apply `sync_package` or `kill_switch` AND update `localStatus = 'executed'`, `result`, and `lastAppliedConfigCommandId` (for `sync_package`).
   - **On Failure:** Roll back the state-change transaction completely so no partial config is left behind, then in a **separate committed local transaction** update `localStatus = 'failed'` and `result` (`syncedToCloud: false`).
6. **Acknowledge Execution:** Call `POST /api/local/commands/:commandId/executed`; on `200 OK`, mark `syncedToCloud = true`.

### 6.2 Crash & Stuck-`delivered` Recovery
- **Crash before step 3:** Command remains `pending` on Cloud → re-fetched on next poll.
- **Crash after step 3, before step 5:** On startup, Local System processes all `localStatus === 'queued'` commands.
- **Crash after step 5, before step 6:** On startup, Local System retries `POST /executed` for all `syncedToCloud === false` records.
- **Commands Stuck in `delivered` on Cloud:** `GET /api/local/commands/pending` returns `status IN ('pending', 'delivered')`, so any command stuck in `delivered` is re-delivered on the next poll; Local System deduplication (step 2) catches it and re-sends `POST /executed` without duplicate execution.

---

## 7. Database Mapping (`remote_commands` & `subscription_logs`)

### 7.1 `remote_commands` Timestamp & Status Rules
| Field | When Set | Update Rule |
| :--- | :--- | :--- |
| `createdAt` | Command creation | Immutable |
| `sentAt` | First `GET /pending` poll returning the command | Set once (`sentAt ?? now()`); never overwritten |
| `deliveredAt` | `POST /delivered` (`pending → delivered`) | Set once (`deliveredAt ?? now()`); also populated on direct `POST /executed` from `pending` |
| `executedAt` | `POST /executed` (`→ executed \| failed`) | Set once on terminal transition |
| `errorMessage` | When `status === 'failed'` | Stores `[errorCode] message` |

### 7.2 `subscription_logs` `eventType` & `metadata` Mapping
| `eventType` | `status` | `remoteCommandId` | `metadata` JSON Structure |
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

**Schema Conclusion:** Existing `remote_commands` and `subscription_logs` tables support the full lifecycle without mandatory schema changes.

---

## 8. Polling, Retry & Error Codes

- **Batch Limit & Ordering:** `GET /api/local/commands/pending` returns up to `20` commands (`status IN ('pending', 'delivered')`) ordered by `id ASC`. If `commands.length === 20`, Local System may poll immediately for the next batch.
- **Timeouts & Backoff:** `10s` HTTP timeout; transient network/`5xx` errors retry with backoff (`15s`, `30s`, `60s`, up to `checkIntervalMinutes`). Cloud never fails commands due to transient outages.
- **Recovery After Restart / Prolonged Disconnection:** On startup, Local System flushes un-synced `POST /executed` acks, runs queued local commands, and immediately polls `POST /wan-check` / `GET /commands/pending`.

| HTTP Status | `errorCode` | Cause |
| :---: | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Missing headers, invalid body, or missing `result.message` on `failed` |
| `401` | `INVALID_CREDENTIALS` | Invalid `X-Domain` or `X-Activation-Code` |
| `403` | `DEVICE_MISMATCH` | `X-Device-Id` does not match bound `subscriptions.device_id` |
| `404` | `COMMAND_NOT_FOUND` | `commandId` not found or belongs to another subscription |
| `409` | `COMMAND_ALREADY_FINALIZED` | Conflicting terminal status for an already finalized command |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected server error (no DB/stack details exposed) |

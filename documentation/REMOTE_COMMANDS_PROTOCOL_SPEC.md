# Remote Commands & Local Integration Protocol Specification (Cloud ↔ Local)

> **Status:** Official Protocol Specification (Pending Implementation)  
> **Scope:** Cloud Subscription System ↔ Local POS System (`Perfumes_v2`)  
> **Transport:** HTTPS (`TLS 1.2+`) with Pull-Based Periodic Polling  
> **Database Compatibility:** `subscriptions`, `packages`, `remote_commands`, & `subscription_logs` in `backend/prisma/schema.prisma`

---

## 1. Architecture Overview

### 1.1 Communication Model
Because the Cloud Subscription System runs on shared hosting (Libyan Spider / Rodan) and client shops may experience intermittent internet connectivity, **Cloud ↔ Local communication uses HTTPS Pull-Based Requests**:

1. **Cloud Side (Authoritative):**
   - Stores client, package, subscription, remote command, and audit log state in MariaDB.
   - Automatically enqueues `sync_package` or `kill_switch` commands in `remote_commands` whenever relevant subscription changes occur, or when an admin issues a manual command.
   - Signs every sync response, WAN check response, and outgoing command with the Cloud **Private Key**.
2. **Local System Side (`Perfumes_v2`):**
   - Connects on initial activation (button press) to pull subscription/package settings.
   - Verifies WAN access periodically when external requests arrive via the shop's Cloudflare Tunnel domain.
   - Polls for pending remote commands, verifies signatures with the embedded **Public Key**, executes commands locally, and reports `delivered` and `executed`/`failed` acknowledgments.
   - Continues normal local POS operations if the Cloud is temporarily unreachable (`01-system-architecture.md`, `04-packages-and-subscriptions.md`).

---

## 2. Quick Reference: All 3 Scenarios & Exact JSON Shapes

> **Developer Shortcut:** Every scenario below explicitly defines **who sends**, **who receives**, **who consumes the response**, **valid responses**, and **every error/rejection case** for that scenario. A developer can build either side directly from this section.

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
- **Response Consumer & Action:** **Local System** verifies `signature` and `serverTime`, then saves `lan`, `wan`, `status`, `expiresAt`, and `nextCheckAt` locally. (Cloud also binds `deviceId` if `unbound`.)

#### 1A. Request
- **Endpoint:** `POST /api/local/subscription/sync`
- **Body:** `{}` *(empty JSON object; credentials are sent in headers)*

#### 1B. Valid Response (`200 OK`)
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
*(All possible `reason` values when `allowed: false`: `WAN_DISABLED`, `SUBSCRIPTION_EXPIRED`, `SUBSCRIPTION_SUSPENDED`, `CLIENT_SUSPENDED`.)*

#### 2D. Error Cases for Scenario 2
- `401 INVALID_CREDENTIALS`, `403 DEVICE_MISMATCH`, `400 VALIDATION_ERROR` (same JSON format as Scenario 1C).
- If Cloud is unreachable (`network error` / `5xx`): Local System uses its cached `validUntil` if still valid, and never blocks local LAN POS.

---

### Scenario 3: Remote Commands Lifecycle (e.g. Extending Expiration from Dec 2026 to May 2027)
- **Trigger:** Admin updates subscription in Cloud (e.g., changes `expiresAt` from `2026-12-31` to `2027-05-31`, changes `maxLanDevices`, toggles `wanEnabled`, or issues `kill_switch`). Local System may be offline when the change is made, so the command stays `pending` until Local polls.
- **Command Sender (Originator):** Cloud Subscription (creates command in `remote_commands`; delivers it when Local polls)
- **Command Receiver:** Local System (`Perfumes_v2`)
- **Result Consumer & Action:** **Cloud Subscription** receives `delivered` and `executed`/`failed` acknowledgments from the Local System, updates `remote_commands.status` + timestamps, logs to `subscription_logs`, and displays the real status in the Admin Panel.

#### 3A. Poll Pending Commands (Cloud → Local)
- **Endpoint:** `GET /api/local/commands/pending`
- **Response (`200 OK` — example: expiration extended from Dec 2026 to May 2027 + kill_switch example):**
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
*(When no commands are pending, `"commands": []` is returned. On auth failure: `401` / `403`.)*

#### 3B. Acknowledge Delivery (Local → Cloud: `pending` → `delivered`)
- **Sender:** Local System | **Receiver & Consumer:** Cloud Subscription
- **Endpoint:** `POST /api/local/commands/:commandId/delivered`
- **Request Body:**
```json
{
  "receivedAt": "2026-12-16T13:00:03.000Z"
}
```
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
- **Valid Response (`200 OK`):**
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
- **Error Cases for 3C:**
  - `400 VALIDATION_ERROR`: `status` is not `executed`/`failed`, `result.success` mismatches `status`, or `result.message` is missing on `failed`.
  - `404 COMMAND_NOT_FOUND`: `commandId` does not exist or belongs to another subscription.
  - `409 COMMAND_ALREADY_FINALIZED`: conflicting terminal status sent for an already finalized command.

---

## 3. Authentication & Device Binding Rules

### 3.1 Authentication Headers
Every request from the Local System to `/api/local/*` MUST include:

| Header | Required | Description |
| :--- | :---: | :--- |
| `X-Domain` | Yes | Client's assigned domain (`subscriptions.domain`) |
| `X-Activation-Code` | Yes | Installation activation key derived from `deviceId` (`subscriptions.activation_code`) |
| `X-Device-Id` | Yes | Local machine hardware/installation identifier (`subscriptions.device_id`) |
| `Content-Type` | On `POST` | `application/json` |

> **Security Rule:** Never pass `activationCode` or `deviceId` in URL query strings (to avoid exposure in server/proxy access logs).

### 3.2 Server-Side Verification & Binding Rules
1. Look up `Subscription` by `domain` AND `activationCode`.
   - If not found (or mismatch): log to `subscription_logs` (`eventType: 'api.local.auth_rejected'`, `status: 'rejected'`, masked `activationCode` in `metadata`) and return `401 Unauthorized` (`INVALID_CREDENTIALS`).
2. Check client status (`clients.status`):
   - If `client.status === 'suspended'`, authentication still identifies the subscription so `wan-check` returns `allowed: false` (`CLIENT_SUSPENDED`) and pending `kill_switch` / `sync_package` commands can still be delivered.
3. Check `deviceId` binding:
   - **Case A (`subscription.deviceId === null`, `bindingStatus === 'unbound'`):**
     - First valid authenticated call binds the device: update `deviceId = X-Device-Id`, `bindingStatus = 'bound'`, and log `subscription.device_bound` (`status: 'success'`).
   - **Case B (`subscription.deviceId === X-Device-Id`):**
     - Valid match. Ensure `bindingStatus = 'bound'` and update `lastVerifiedAt = now()`.
   - **Case C (`subscription.deviceId !== X-Device-Id`):**
     - Reject with `403 Forbidden` (`DEVICE_MISMATCH`), log to `subscription_logs` (`eventType: 'api.local.device_mismatch'`, `status: 'rejected'`), and do **not** return subscription data or commands.

### 3.3 Safe Credential Rotation (`domain` or `activationCode` Changes)
- If an admin changes `domain` or `activationCode` in the Cloud, updating `domain` or `activationCode` MUST reset `bindingStatus = 'unbound'` (and clear `deviceId = null` if `activationCode` changed) so the Local System can re-bind cleanly once updated locally with the new credentials.

---

## 4. Command Types & Responsibilities

### 4.1 `sync_package`
Synchronizes the **complete** subscription and service configuration snapshot to the Local System. Never send partial diffs.
- `lan.enabled` & `lan.maxDevices` (additional LAN devices excluding `localhost`).
- `wan.enabled` & `wan.checkIntervalMinutes`.
- `status` (`'active' | 'expired' | 'suspended'`), `startsAt`, `expiresAt` (`null` allowed for LAN-only).

### 4.2 `kill_switch`
Explicitly disables the **entire** local subscription/installation immediately.
- **Distinction:** Disabling `wan.enabled` via `sync_package` disables WAN access only while local LAN POS continues working. Disabling `lan.enabled` via `sync_package` disables additional LAN POS terminals. `kill_switch` deactivates the entire local subscription.

---

## 5. Digital Signature & Anti-Replay Rules

### 5.1 Asymmetric Signing (`Ed25519`)
- **Algorithm:** `Ed25519` (native in Node.js 20 `crypto`; 64-byte Base64 signatures).
- **Private Key:** Stored exclusively in the Cloud environment (`.env` / host secret storage outside Git). Never exposed in API responses, logs, or frontend code.
- **Public Key:** Embedded/configured in the Local System (`Perfumes_v2`) with `keyId` (e.g., `"k1"`) to support key rotation.

### 5.2 Canonical Signed Payloads
The Cloud signs UTF-8 bytes of deterministic JSON objects:

- **For `POST /api/local/subscription/sync` and `POST /api/local/wan-check`:**
```json
{
  "endpoint": "/api/local/wan-check",
  "serverTime": "2026-12-16T13:00:00.000Z",
  "nextCheckAt": "2026-12-16T14:00:00.000Z",
  "data": { ... }
}
```
- **For each command in `GET /api/local/commands/pending`:**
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

- **Mandatory Rejection Rule (`06-security-and-signatures.md`):** If signature verification fails, the Local System MUST **reject and ignore** the response/command and log the failure locally.

### 5.3 Server Time, Clock-Rollback, & Replay Protection
- Every Cloud response includes `serverTime` (UTC ISO 8601).
- The Local System persists `lastTrustedServerTime`:
  - Reject responses with `serverTime < lastTrustedServerTime - 60s` as potential replay.
  - Detect local OS clock rollback when `localNow < lastTrustedServerTime`.
- Commands use monotonically increasing `commandId` + server-side state transitions + local `executedCommandIds` ledger to prevent duplicate execution.

---

## 6. Command Lifecycle, Idempotency & Retry Rules

### 6.1 Status Transitions
```
                (poll)              (POST /delivered)            (POST /executed)
[Created] ──► pending ──────────────────────────────────► delivered ──────────────► executed
                 │                                            │
                 └──────────────(direct execution ack)────────┴───────────────────► failed
```

- **Idempotency:**
  - `POST /delivered` on an already `delivered`, `executed`, or `failed` command returns `200 OK` without overwriting timestamps or terminal states.
  - `POST /executed` matching the existing terminal state returns `200 OK`; conflicting terminal state returns `409 Conflict` (`COMMAND_ALREADY_FINALIZED`).
- **Retry & Timeout:**
  - Local System HTTP timeout: `10s`.
  - Network / `5xx` errors do NOT fail commands; transient outages leave `status = 'pending'` (`07-remote-commands-and-logs.md`), and the Local System retries with backoff (`15s`, `30s`, `60s`, up to `checkIntervalMinutes`) without blocking local POS sales.

---

## 7. Subscription Change Lifecycle (Trigger Matrix)

| Cloud Action | Generates Command? | Command Type | Notes |
| :--- | :---: | :--- | :--- |
| Create/Edit Client (`name`, `phone`, `email`, `notes`) | **No** | — | Metadata only |
| Suspend Client (`clients.status = 'suspended'`) | **Yes** | `kill_switch` | Disables local subscription |
| Create Subscription (`POST /subscription`) | **Optional** | `sync_package` | Initial sync button (`Scenario 1`) also pulls full config |
| Change `lanEnabled` or `maxLanDevices` | **Yes** | `sync_package` | Full configuration snapshot |
| Change `wanEnabled` or `checkIntervalMinutes` | **Yes** | `sync_package` | Full configuration snapshot |
| Change `expiresAt` or `startsAt` | **Yes** | `sync_package` | Full configuration snapshot |
| Suspend Subscription (`status = 'suspended'`) | **Yes** | `kill_switch` | Disables entire local subscription |
| Reactivate Subscription (`status = 'active'`) | **Yes** | `sync_package` | Restores active configuration snapshot |
| Expire Subscription (`status = 'expired'`) | **Yes** | `sync_package` | Sends `status: 'expired'` snapshot |
| Change `domain` or `activationCode` | **No** *(resets binding)* | — | Resets `bindingStatus = 'unbound'` (`deviceId = null` if code changed) |
| Manual Admin Action: Force Sync / Kill Switch | **Yes** | `sync_package` / `kill_switch` | Audited in `subscription_logs` |

---

## 8. Standard Error Codes

| HTTP Status | `errorCode` | Cause |
| :---: | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Invalid request body, missing `result.message` on failure, invalid `commandId` |
| `401` | `INVALID_CREDENTIALS` | Missing or non-matching `X-Domain` / `X-Activation-Code` |
| `403` | `DEVICE_MISMATCH` | `X-Device-Id` does not match the bound `subscriptions.device_id` |
| `404` | `COMMAND_NOT_FOUND` | `commandId` does not exist or belongs to a different subscription |
| `409` | `COMMAND_ALREADY_FINALIZED` | Conflicting terminal status sent for an already finalized command |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected server error (no DB/stack details exposed) |

---

## 9. Database Compatibility Assessment

Existing `remote_commands` and `subscription_logs` tables in [schema.prisma](file:///home/taqniya/Desktop/Cloud-Subscription/backend/prisma/schema.prisma) support all three scenarios **without mandatory schema changes**:
- `remote_commands`: `id`, `subscriptionId`, `commandType`, `status`, `payload`, `errorMessage`, `sentAt`, `deliveredAt`, `executedAt`, `createdAt`, `updatedAt`.
- `subscription_logs`: `id`, `subscriptionId`, `clientId`, `packageId`, `remoteCommandId`, `eventType`, `status`, `message`, `metadata`, `createdAt`.
- Optional future enhancement (non-blocking): adding `resultMessage` (`Text?`) to `remote_commands` if the Admin UI needs success messages without reading `subscription_logs`.

---

## 10. Local System Implementation Checklist (`Perfumes_v2`)

1. Embed the Cloud `Ed25519` **Public Key** (`keyId`) in local configuration.
2. Send `X-Domain`, `X-Activation-Code`, `X-Device-Id` headers over HTTPS on every `/api/local/*` call.
3. Implement **Scenario 1** (`POST /api/local/subscription/sync`) on the Activation/Sync button, verify `signature`, and persist local settings + `lastTrustedServerTime`.
4. Implement **Scenario 2** (`POST /api/local/wan-check`) for external domain traffic, verify `signature`, cache `validUntil` on `allowed: true`, and trigger command polling immediately if `pendingCommandsCount > 0`.
5. Implement **Scenario 3** (`GET /api/local/commands/pending`, `POST .../delivered`, `POST .../executed`) with `executedCommandIds` deduplication and `10s` timeout + backoff retries.
6. Never block local POS sales if the Cloud is unreachable.

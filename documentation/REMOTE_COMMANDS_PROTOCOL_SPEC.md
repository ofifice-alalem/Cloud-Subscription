# Remote Commands Communication Protocol Specification (Cloud ↔ Local)

> **Status:** Official Protocol Specification (Pending Implementation)  
> **Scope:** Cloud Subscription System ↔ Local POS System (`Perfumes_v2`)  
> **Transport:** HTTPS (`TLS 1.2+`) with Pull-Based Periodic Polling  
> **Database Compatibility:** `remote_commands` & `subscription_logs` in `backend/prisma/schema.prisma`

---

## 1. Architecture Overview

### 1.1 Communication Model
Because the Cloud Subscription System runs on shared hosting (Libyan Spider / Rodan) and client shops may experience intermittent internet connectivity, **Cloud ↔ Local communication uses HTTPS Pull-Based Polling**:

1. **Cloud Side (Authoritative):**
   - Stores client, package, subscription, remote command, and audit log state in MariaDB.
   - Automatically enqueues `sync_package` or `kill_switch` commands in `remote_commands` whenever relevant subscription changes occur, or when an admin issues a manual command.
   - Signs every outgoing command with the Cloud **Private Key**.
2. **Local System Side (`Perfumes_v2`):**
   - Polls the Cloud periodically (using `checkIntervalMinutes`) over HTTPS.
   - Authenticates using its bound installation credentials (`domain`, `activationCode`, `deviceId`).
   - Verifies the Cloud **digital signature** using the embedded **Public Key** and checks `serverTime` against clock rollback before executing any command.
   - Sends separate delivery (`delivered`) and execution (`executed` / `failed`) acknowledgments back to the Cloud.
   - Continues normal local POS operations if the Cloud is temporarily unreachable (`01-system-architecture.md`, `04-packages-and-subscriptions.md`).

---

## 2. Authentication & Device Binding Flow

### 2.1 Authentication Headers
Every request from the Local System to `/api/local/*` MUST include:

| Header | Required | Description |
| :--- | :---: | :--- |
| `X-Domain` | Yes | Client's assigned domain (`subscriptions.domain`) |
| `X-Activation-Code` | Yes | Installation activation key derived from `deviceId` (`subscriptions.activation_code`) |
| `X-Device-Id` | Yes | Local machine hardware/installation identifier (`subscriptions.device_id`) |
| `Content-Type` | On `POST` | `application/json` |

> **Security Rule:** Never pass `activationCode` or `deviceId` in URL query strings (to avoid exposure in server/proxy access logs).

### 2.2 Server-Side Verification & Binding Rules
1. Look up `Subscription` by `domain` AND `activationCode`.
   - If not found (or `domain` / `activationCode` mismatch):
     - Log to `subscription_logs` (`eventType: 'api.local.auth_rejected'`, `status: 'rejected'`, masked `activationCode` in `metadata`).
     - Return `401 Unauthorized` (`INVALID_CREDENTIALS`).
2. Check client status (`clients.status`):
   - If `client.status === 'suspended'`, authentication still identifies the subscription so pending `kill_switch` / `sync_package` commands can be delivered (do **not** silently drop commands for suspended clients, otherwise the local system would never receive the suspension!).
3. Check `deviceId` binding:
   - **Case A (`subscription.deviceId === null`, `bindingStatus === 'unbound'`):**
     - First valid authenticated call binds the device: update `deviceId = X-Device-Id`, `bindingStatus = 'bound'`, and log `subscription.device_bound` (`status: 'success'`).
   - **Case B (`subscription.deviceId === X-Device-Id`):**
     - Valid match. Ensure `bindingStatus = 'bound'` and update `lastVerifiedAt = now()`.
   - **Case C (`subscription.deviceId !== X-Device-Id`):**
     - Reject with `403 Forbidden` (`DEVICE_MISMATCH`).
     - Log to `subscription_logs` (`eventType: 'api.local.device_mismatch'`, `status: 'rejected'`, `metadata` containing expected vs received `deviceId`).
     - Do **not** return any commands.

### 2.3 Safe Credential Rotation (`domain` or `activationCode` Changes)
- Because `activationCode` is derived from `deviceId` and `domain` identifies the shop installation:
  - If an admin changes `domain` or `activationCode` in the Cloud, the Cloud **cannot** push that change to a Local System that only authenticates with the old credentials.
  - **Protocol Rule:** Updating `domain` or `activationCode` on the Cloud MUST reset `bindingStatus = 'unbound'` (and clear `deviceId = null` if `activationCode` changed) so the Local System can re-bind cleanly once updated locally with the new `domain` / `activationCode`.

---

## 3. Command Types & Payloads

### 3.1 `sync_package`
Synchronizes the **complete** subscription and service configuration snapshot to the Local System. Never send partial diffs.

**Payload Schema (`payload` JSON):**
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

- `lan.enabled`: Independent boolean for local network POS functionality.
- `lan.maxDevices`: Maximum additional LAN devices (excluding `localhost`).
- `wan.enabled`: Independent boolean for cloud/WAN internet access.
- `wan.checkIntervalMinutes`: Polling interval in minutes.
- `status`: `'active' | 'expired' | 'suspended'`.
- `expiresAt`: ISO 8601 UTC timestamp or `null` (when LAN-only without a WAN expiration date).

### 3.2 `kill_switch`
Explicitly disables the **entire** local subscription/installation (e.g., administrative termination or severe abuse/suspension).

**Distinction from `sync_package`:**
- Disabling `wan.enabled` via `sync_package` disables internet/WAN features only; local LAN POS continues working.
- Disabling `lan.enabled` via `sync_package` disables additional LAN POS terminals while keeping subscription identity intact.
- `kill_switch` instructs the Local System to **deactivate the entire local subscription** immediately.

**Payload Schema (`payload` JSON):**
```json
{
  "subscriptionId": 10,
  "clientId": 3,
  "reason": "Administrative suspension",
  "issuedAt": "2026-12-16T13:00:00.000Z"
}
```

---

## 4. Digital Signature & Anti-Replay Rules

### 4.1 Asymmetric Signing (`Ed25519`)
- **Algorithm:** `Ed25519` (native in Node.js 20 `crypto`; 64-byte Base64 signatures).
- **Key Storage:**
  - **Private Key:** Stored exclusively in the Cloud environment (`.env` / host secret storage outside Git). Never exposed in API responses, logs, or frontend code.
  - **Public Key:** Embedded/configured in the Local System (`Perfumes_v2`) to verify every command before execution.
- **Key Rotation Support:** Every signed command envelope includes `keyId` (e.g., `"k1"`) so the Local System can support multiple public keys during key rotation.

### 4.2 Canonical Signed Message
To prevent ambiguity across languages/runtimes, the Cloud signs the UTF-8 bytes of a deterministic JSON object with keys in exact order:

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

- The Local System reconstructs this canonical payload (using a deterministic/sorted-key JSON serializer) and verifies `signature` (Base64) against the Cloud `Public Key`.
- **Mandatory Rejection Rule (`06-security-and-signatures.md`):** If signature verification fails, the Local System MUST **reject and ignore** the command, MUST NOT apply changes, and SHOULD log the tampering/verification failure locally.

### 4.3 Server Time, Clock-Rollback, & Replay Protection
- Every Cloud response includes `serverTime` (UTC ISO 8601).
- The Local System persists `lastTrustedServerTime`:
  - If `serverTime` in a new response is earlier than `lastTrustedServerTime - 60s`, reject as potential replay/clock tampering.
  - If the local OS clock is earlier than `lastTrustedServerTime`, the Local System detects clock rollback and refuses to extend local expiration windows.
- **Command Replay Prevention:** Each command has a unique, monotonically increasing `commandId` and server-side state transitions (`pending` → `delivered` → `executed` | `failed`). The Local System also maintains a local store of `executedCommandIds`.

---

## 5. Endpoints Contract

All endpoints below are mounted under `/api/local` and require the authentication headers from Section 2.1.

### 5.1 Poll Pending Commands
- **Method & Path:** `GET /api/local/commands/pending`
- **Behavior:**
  - Authenticates and binds/verifies the device, updates `subscriptions.lastVerifiedAt`.
  - Queries `remote_commands` for `subscriptionId` where `status IN ('pending', 'delivered')` ordered by `id ASC` (up to `20` per poll).
  - Sets `sentAt = now()` on any `pending` command that has `sentAt === null`.
  - Signs each command envelope with the Cloud Private Key.

- **Success Response (`200 OK`):**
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
*(When no commands are pending, `"commands": []` is returned with `200 OK`.)*

---

### 5.2 Acknowledge Command Delivery
- **Method & Path:** `POST /api/local/commands/:commandId/delivered`
- **Purpose:** Confirms the Local System received and verified the command signature before/upon queuing it for local execution.
- **Request Body (optional):**
```json
{
  "receivedAt": "2026-12-16T13:00:03.000Z"
}
```
- **Server Transition:**
  - Verifies `:commandId` belongs to the authenticated `subscriptionId` (`404` if not found or belongs to another subscription).
  - If `status === 'pending'`: updates `status = 'delivered'`, `deliveredAt = now()`, and logs `command.delivered` (`status: 'success'`) in `subscription_logs`.
  - **Idempotency:** If `status` is already `'delivered'`, `'executed'`, or `'failed'`, returns `200 OK` without modifying `deliveredAt` or overwriting terminal states.

- **Success Response (`200 OK`):**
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

### 5.3 Report Command Execution Result
- **Method & Path:** `POST /api/local/commands/:commandId/executed`
- **Purpose:** Reports whether local execution succeeded (`executed`) or failed (`failed`).

#### Request Body (Execution Success)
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

#### Request Body (Execution Failure)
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

- **Validation Rules:**
  - `status` MUST be `'executed'` or `'failed'`.
  - `result.success` MUST be boolean and match `status` (`true` for `'executed'`, `false` for `'failed'`).
  - When `status === 'failed'`, `result.message` is required (non-empty string) and `result.errorCode` is recommended.
- **Server Transition & Idempotency:**
  - Verifies `:commandId` belongs to the authenticated `subscriptionId`.
  - If `status` in DB is `'pending'` or `'delivered'`:
    - Sets `status = body.status`, `executedAt = now()`, `deliveredAt = deliveredAt ?? now()`.
    - If `'failed'`, stores `[errorCode] message` in `remote_commands.errorMessage`.
    - Inserts `subscription_logs` entry (`remoteCommandId`, `subscriptionId`, `clientId`, `eventType: 'command.executed' | 'command.failed'`, `status: 'success' | 'failed'`, `metadata: result`).
  - **Idempotency:**
    - If DB `status` already equals `body.status` (`executed` == `executed`, or `failed` == `failed`): return `200 OK` (no-op).
    - If DB `status` is a different terminal state (e.g., already `executed` and client sends `failed`): return `409 Conflict` (`COMMAND_ALREADY_FINALIZED`).

- **Success Response (`200 OK`):**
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

## 6. Command Lifecycle & Status Transitions

```
                (poll)              (POST /delivered)            (POST /executed)
[Created] ──► pending ──────────────────────────────────► delivered ──────────────► executed
                 │                                            │
                 └──────────────(direct execution ack)────────┴───────────────────► failed
```

| Status | Meaning | Next Valid States |
| :--- | :--- | :--- |
| `pending` | Created by Cloud; awaiting delivery (remains `pending` on network outage) | `delivered`, `executed`, `failed` |
| `delivered` | Received & signature-verified by Local System (`deliveredAt` set) | `executed`, `failed` |
| `executed` | Successfully applied on Local System (`executedAt` set) — **Terminal** | *(none)* |
| `failed` | Terminal execution failure on Local System (`errorMessage` set) — **Terminal** | *(none)* |

---

## 7. Subscription Change Lifecycle (Trigger Matrix)

| Cloud Action | Generates Command? | Command Type | Notes |
| :--- | :---: | :--- | :--- |
| Create/Edit Client (`name`, `phone`, `email`, `notes`) | **No** | — | Metadata only; no effect on local enforcement |
| Suspend Client (`clients.status = 'suspended'`) | **Yes** | `kill_switch` | Disables local subscription if client is suspended |
| Create Subscription (`POST /subscription`) | **Optional** | `sync_package` | Local system receives initial config on first poll/sync |
| Change `lanEnabled` or `maxLanDevices` | **Yes** | `sync_package` | Full configuration snapshot |
| Change `wanEnabled` or `checkIntervalMinutes` | **Yes** | `sync_package` | Full configuration snapshot |
| Change `expiresAt` or `startsAt` | **Yes** | `sync_package` | Full configuration snapshot |
| Suspend Subscription (`status = 'suspended'`) | **Yes** | `kill_switch` | Disables entire local subscription |
| Reactivate Subscription (`status = 'active'`) | **Yes** | `sync_package` | Restores full active configuration snapshot |
| Expire Subscription (`status = 'expired'`) | **Yes** | `sync_package` | Sends `status: 'expired'` snapshot |
| Change `domain` or `activationCode` | **No** *(resets binding)* | — | Resets `bindingStatus = 'unbound'` (`deviceId = null` if code changed) |
| Manual Admin Action: Force Sync / Kill Switch | **Yes** | `sync_package` / `kill_switch` | Audited in `subscription_logs` |

> **Deduplication Optimization (Recommended):** Before inserting a new `pending` `sync_package` command, if an un-delivered `pending` `sync_package` already exists for the same `subscriptionId`, either supersede/update its `payload` or mark the older un-sent one superseded so the Local System always applies the latest state cleanly.

---

## 8. Retry, Timeout & Error Codes

### 8.1 Retry & Timeout Policy
- **HTTP Request Timeout:** `10` seconds per request on the Local System.
- **Network / 5xx Failure:** Local System does NOT mark the command failed locally; it retries on the next poll or with exponential backoff (`15s`, `30s`, `60s`, up to `checkIntervalMinutes`).
- **Cloud State on Outage:** Transient connection errors NEVER move a command to `failed` (`07-remote-commands-and-logs.md`).

### 8.2 Standard Error Codes

| HTTP Status | `errorCode` / `message` | Cause |
| :---: | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Invalid request body, missing `result.message` on failure, invalid `commandId` |
| `401` | `INVALID_CREDENTIALS` | Missing or non-matching `X-Domain` / `X-Activation-Code` |
| `403` | `DEVICE_MISMATCH` | `X-Device-Id` does not match the bound `subscriptions.device_id` |
| `404` | `COMMAND_NOT_FOUND` | `commandId` does not exist or belongs to a different subscription |
| `409` | `COMMAND_ALREADY_FINALIZED` | Conflicting terminal status sent for an already finalized command |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected server error (no DB/stack details exposed) |

---

## 9. Database Compatibility Assessment

Review of `remote_commands` and `subscription_logs` in [schema.prisma](file:///home/taqniya/Desktop/Cloud-Subscription/backend/prisma/schema.prisma):

- **`remote_commands` existing fields:**
  - `id`, `subscriptionId`, `commandType` (`kill_switch` | `sync_package`), `status` (`pending` | `delivered` | `executed` | `failed`), `payload` (`Json`), `errorMessage` (`Text`), `sentAt`, `deliveredAt`, `executedAt`, `createdAt`, `updatedAt`.
- **`subscription_logs` existing fields:**
  - `id`, `subscriptionId`, `clientId`, `packageId`, `remoteCommandId`, `eventType`, `status`, `message`, `metadata` (`Json`), `createdAt`.

**Compatibility Conclusion:**
1. **No blocking schema changes are required.** The existing `remote_commands` and `subscription_logs` tables support the entire protocol lifecycle:
   - `payload` stores the command snapshot (and optionally `keyId`/`signature` or signature can be computed deterministically at poll time from `id`, `commandType`, `subscriptionId`, `createdAt`, `serverTime`, `payload`).
   - `errorMessage` stores failure details.
   - `subscription_logs.metadata` stores full execution `result` payloads, masked credentials, and rejection details linked via `remoteCommandId`.
2. **Minor Non-Blocking Observation:**
   - If the future Remote Commands Admin UI needs to display the success `result.message` directly from `remote_commands` without joining `subscription_logs`, an optional `resultMessage` (`Text?`) column could be added later — however, reading it from `subscription_logs` (`remoteCommandId`) already works without any migration.

---

## 10. Local System Implementation Checklist (`Perfumes_v2`)

To implement the Local System side without guessing:
1. Embed the Cloud **Public Key** (`Ed25519`) and `keyId` in local configuration.
2. Store `domain`, `activationCode`, and `deviceId` securely locally; send them via `X-Domain`, `X-Activation-Code`, `X-Device-Id` headers over HTTPS.
3. Implement a periodic background worker polling `GET /api/local/commands/pending` every `checkIntervalMinutes` (with `10s` timeout and backoff on transient errors).
4. On response:
   - Validate `serverTime` against `lastTrustedServerTime` (protect against clock rollback).
   - For each command in `commands` (in ascending `commandId` order):
     1. Check `executedCommandIds` locally: if already executed, skip re-execution and re-send `POST /executed` to sync the Cloud.
     2. Verify `signature` over the canonical payload using the Cloud Public Key. If invalid, abort and log locally.
     3. Call `POST /api/local/commands/:commandId/delivered`.
     4. Execute `sync_package` (persist full `lan`, `wan`, `status`, `expiresAt` locally) or `kill_switch` (disable local subscription access).
     5. Record `commandId` in `executedCommandIds` (if succeeded) and call `POST /api/local/commands/:commandId/executed` with `status: 'executed'` or `status: 'failed'`.
5. Never block local POS sales if the Cloud is unreachable during polling.

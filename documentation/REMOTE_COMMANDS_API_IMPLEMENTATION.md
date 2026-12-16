# Remote Commands Cloud API Implementation

## 1. Overview

This document summarizes the Cloud-side Remote Commands API implementation in `backend/`, built strictly according to `documentation/REMOTE_COMMANDS_PROTOCOL_SPEC.md` using the existing Node.js, Express, TypeScript, Prisma, and MariaDB stack without modifying the database schema or migrations.

## 2. Implemented Endpoints

All endpoints are mounted under `/api/local` and protected by `localAuthMiddleware`:

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/local/subscription/sync` | Returns a signed full snapshot of the subscription, LAN/WAN settings, and pending command count. |
| `POST` | `/api/local/wan-check` | Returns a signed WAN authorization decision (`allowed`, `reason`, `validUntil`) and pending command count. |
| `GET` | `/api/local/commands/pending` | Returns up to 20 `pending` or `delivered` commands ordered by `id ASC`, each individually signed. Sets `sentAt` on first delivery. |
| `POST` | `/api/local/commands/:commandId/delivered` | Marks a `pending` command as `delivered` (idempotent if already `delivered`, `executed`, or `failed`) and logs `command.delivered`. |
| `POST` | `/api/local/commands/:commandId/executed` | Records final execution outcome (`executed` or `failed`), stores `errorMessage` on failure, enforces `409 COMMAND_ALREADY_FINALIZED` on conflicting final states, and logs `command.executed` or `command.failed`. |

## 3. Authentication & Device Binding

Every `/api/local/*` request requires:
- `X-Domain`: Subscription domain
- `X-Activation-Code`: Subscription activation code
- `X-Device-Id`: Local installation device identifier

Behavior:
1. Missing headers return `400 VALIDATION_ERROR`.
2. Unknown domain or mismatched activation code logs `api.local.auth_rejected` with a **masked** activation code (e.g., `SECRET-****-9999`) and returns `401 INVALID_CREDENTIALS`.
3. First-time device binding uses an atomic `updateMany` where `deviceId: null` to prevent race conditions, sets `bindingStatus = 'bound'`, and logs `subscription.device_bound`.
4. Subsequent requests with the same `deviceId` update `lastVerifiedAt`.
5. Requests from a different `deviceId` log `api.local.device_mismatch` and return `403 DEVICE_MISMATCH`.
6. Suspended clients and suspended subscriptions still authenticate so the Local System can receive `kill_switch` commands and signed WAN denial responses.

## 4. Digital Signatures & Environment Configuration

Responses for `/api/local/subscription/sync`, `/api/local/wan-check`, and each command envelope in `/api/local/commands/pending` are canonicalized using RFC 8785 (`canonicalize`) and signed with Ed25519 using Node.js `crypto`.

Required backend environment variables:
- `CLOUD_SIGNING_KEY_ID`: Active key identifier (e.g., `k1`).
- `CLOUD_SIGNING_PRIVATE_KEY`: PKCS#8 PEM-encoded Ed25519 private key (multiline or `\n`-escaped).

Security behavior:
- Private keys remain exclusively on the backend and are never returned in API responses, frontend variables, or logs.
- If `CLOUD_SIGNING_KEY_ID` or `CLOUD_SIGNING_PRIVATE_KEY` is missing, invalid, or not an Ed25519 key, the API fails closed with `500 INTERNAL_SERVER_ERROR` and never returns unsigned responses.

Example key generation (offline, never commit private keys):
```bash
openssl genpkey -algorithm Ed25519 -out cloud-signing-private.pem
openssl pkey -in cloud-signing-private.pem -pubout -out cloud-signing-public.pem
```

## 5. Automatic Command Generation & Lifecycle

Commands are created transactionally inside `prisma.$transaction` alongside business updates:

- **Subscription updates (`PATCH /api/clients/:clientId/subscription`):**
  - Transitioning `status` to `suspended` or `expired` enqueues `kill_switch`.
  - Changes to LAN settings, WAN settings, dates, `domain`, `activationCode`, or reactivation (`status` back to `active`) enqueue `sync_package`.
  - Rotating `activationCode` resets `deviceId = null` and `bindingStatus = 'unbound'` and logs `subscription.credentials_rotated`.
- **Client updates (`PATCH /api/clients/:clientId`):**
  - Transitioning client `status` from `active` to `suspended` enqueues `kill_switch` (if the client has a subscription).
  - Transitioning client `status` from `suspended` to `active` enqueues `sync_package` when the subscription itself is `active`.
  - Unrelated client edits (`name`, `phone`, `email`, `notes`) do not generate commands.
- **Deduplication:** Consecutive `sync_package` updates before polling reuse the latest unsent `pending` `sync_package` (`sentAt === null`) only if it is the newest command for that subscription, preserving execution order after any `kill_switch`.

## 6. Verification & Remaining Limitations

- Verified with `npx prisma validate`, `npm test` (5 test files, 27 tests passing including 11 Remote Commands Cloud API integration tests), and `npm run build` (`tsc`) in `backend/`.
- **Remaining protocol/operational notes:**
  - When `domain` or `activationCode` is rotated, the Local System requires manual re-entry/re-activation with the new credentials per Section 3.4 of `REMOTE_COMMANDS_PROTOCOL_SPEC.md`.
  - Only a single active signing key (`CLOUD_SIGNING_KEY_ID` / `CLOUD_SIGNING_PRIVATE_KEY`) is configured initially.

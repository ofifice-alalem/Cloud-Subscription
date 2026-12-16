# Subscriptions Management API Specification

**Base Path:** `/api/clients/:id/subscription`  
**Content-Type:** `application/json`  
**Database Models:** `Subscription` (`subscriptions`) + client-owned `Package` (`packages`)

---

## 1. Core Business Rules

1. **One Subscription Per Client:** Each client can have **at most one** subscription. Attempting `POST /api/clients/:id/subscription` when a subscription already exists returns `409 Conflict`.
2. **Independent LAN & WAN Services:** LAN (`lanEnabled`, `maxLanDevices`) and WAN (`wanEnabled`, `checkIntervalMinutes`) are configured independently within that single subscription's client-owned `Package` record.
3. **Strict Client Isolation:** Every `Package` belongs to a single `clientId`, enforced in MariaDB via the composite foreign key `(package_id, client_id)`. Updating one client's settings cannot affect any other client.

---

## 2. Subscription & Service Configuration Fields

| Field | Type | Required on Create | Writable | Description |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `number` | — | No | Subscription ID (DB-managed) |
| `clientId` | `number` | — | No | Owning client ID (from path `:id`) |
| `packageId` | `number` | — | No | Client-owned package ID (DB-managed) |
| `packageName` | `string` | No (default: `'اشتراك العميل'`) | Yes | Service/package label (max 191 chars) |
| `domain` | `string` | Yes | Yes | Unique installation domain (max 255 chars) |
| `activationCode` | `string` | Yes | Yes | Unique activation code derived from `deviceId` (max 128 chars) |
| `deviceId` | `string \| null` | No | Yes | Unique bound device ID (nullable, max 191 chars) |
| `bindingStatus` | `'unbound' \| 'bound' \| 'mismatch'` | No (default: `'unbound'`) | Yes | Installation binding status |
| `status` | `'active' \| 'expired' \| 'suspended'` | No (default: `'active'`) | Yes | Subscription lifecycle status |
| `startsAt` | `string` (ISO 8601) | No (default: now) | Yes | Subscription start timestamp |
| `expiresAt` | `string \| null` (ISO 8601) | Required when `wanEnabled` is `true` | Yes | WAN subscription expiration timestamp (`null` allowed for LAN-only) |
| `lastVerifiedAt` | `string \| null` | — | No | Last successful WAN verification timestamp (DB-managed) |
| `lanEnabled` | `boolean` | No (default: `true`) | Yes | Independent LAN service toggle |
| `maxLanDevices` | `number` (integer `>= 0`) | No (default: `0`) | Yes | Maximum additional LAN devices (excluding `localhost`) |
| `wanEnabled` | `boolean` | No (default: `false`) | Yes | Independent WAN service toggle |
| `checkIntervalMinutes` | `number` (integer `>= 1`) | No (default: `60`) | Yes | Periodic cloud check interval in minutes |
| `isActive` | `boolean` | No (default: `true`) | Yes | Whether the client package config is active |
| `createdAt` | `string` (ISO 8601) | — | No | DB-managed |
| `updatedAt` | `string` (ISO 8601) | — | No | DB-managed |

> **Protected Fields:** Requests containing `id`, `clientId`, `packageId`, `lastVerifiedAt`, `createdAt`, `updatedAt` (or their `snake_case` equivalents) are rejected with `400 Bad Request`.

---

## 3. Endpoints

### 3.1 Retrieve Client Subscription
- **Method & Path:** `GET /api/clients/:id/subscription`
- **Response (`200 OK`):**
```json
{
  "status": "ok",
  "data": {
    "id": 1,
    "clientId": 1,
    "packageId": 1,
    "packageName": "اشتراك العميل",
    "domain": "shop1.example.com",
    "activationCode": "ACT-SHOP1-XYZ",
    "deviceId": "DEV-001",
    "bindingStatus": "unbound",
    "status": "active",
    "startsAt": "2026-12-16T11:00:00.000Z",
    "expiresAt": "2027-12-31T23:59:59.000Z",
    "lastVerifiedAt": null,
    "lanEnabled": true,
    "maxLanDevices": 5,
    "wanEnabled": false,
    "checkIntervalMinutes": 60,
    "isActive": true,
    "createdAt": "2026-12-16T11:00:00.000Z",
    "updatedAt": "2026-12-16T11:00:00.000Z"
  }
}
```

---

### 3.2 Create Client Subscription
- **Method & Path:** `POST /api/clients/:id/subscription`
- **Request Body:**
```json
{
  "domain": "shop1.example.com",
  "activationCode": "ACT-SHOP1-XYZ",
  "deviceId": "DEV-001",
  "expiresAt": "2027-12-31T23:59:59.000Z",
  "lanEnabled": true,
  "maxLanDevices": 5,
  "wanEnabled": false,
  "checkIntervalMinutes": 60
}
```
- **Response (`201 Created`):** Same structure as `GET` (`{ "status": "ok", "data": ... }`).

---

### 3.3 Update Client Subscription & Service Settings
- **Method & Path:** `PATCH /api/clients/:id/subscription`
- **Request Body (example: updating LAN or WAN independently):**
```json
{
  "wanEnabled": true,
  "checkIntervalMinutes": 30
}
```
- **Response (`200 OK`):** Returns the full updated subscription and service configuration (`{ "status": "ok", "data": ... }`).

---

## 4. Error Responses

- **`400 Bad Request` (Invalid client ID or validation error):**
```json
{
  "status": "error",
  "message": "Validation failed",
  "errors": {
    "domain": "domain is required and must be a non-empty string",
    "maxLanDevices": "maxLanDevices must be an integer >= 0"
  }
}
```
- **`404 Not Found` (Missing client or missing subscription):**
```json
{
  "status": "error",
  "message": "Client not found"
}
```
or
```json
{
  "status": "error",
  "message": "Subscription not found"
}
```
- **`409 Conflict` (Duplicate subscription for client, or duplicate `domain` / `activationCode` / `deviceId`):**
```json
{
  "status": "error",
  "message": "Client already has a subscription"
}
```
- **`500 Internal Server Error`:**
```json
{
  "status": "error",
  "message": "Internal server error"
}
```

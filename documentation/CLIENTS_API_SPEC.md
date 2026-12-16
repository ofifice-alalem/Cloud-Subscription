# Clients Management API Specification

**Base Path:** `/api/clients`  
**Content-Type:** `application/json`  
**Database Model:** `Client` (`clients` table in MariaDB via Prisma)

---

## 1. Client Object Schema

Matches `Client` in [schema.prisma](file:///home/taqniya/Desktop/Cloud-Subscription/backend/prisma/schema.prisma) and `Client` in [client.ts](file:///home/taqniya/Desktop/Cloud-Subscription/frontend/src/types/client.ts):

| Field | Type | Nullable | Writable | Notes |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `number` | No | No | Auto-increment primary key (DB-managed) |
| `name` | `string` | No | Yes | Required on create, max 191 chars |
| `phone` | `string \| null` | Yes | Yes | Optional, max 50 chars |
| `email` | `string \| null` | Yes | Yes | Optional, valid email format, max 191 chars |
| `status` | `'active' \| 'suspended'` | No | Yes | Defaults to `'active'` on create |
| `notes` | `string \| null` | Yes | Yes | Optional administrative notes |
| `createdAt` | `string` (ISO 8601) | No | No | DB-managed |
| `updatedAt` | `string` (ISO 8601) | No | No | DB-managed |

> **Security Rule:** Requests containing `id`, `createdAt`, `updatedAt`, `created_at`, or `updated_at` are rejected with `400 Bad Request`.

---

## 2. Endpoints

### 2.1 List All Clients
- **Method & Path:** `GET /api/clients`
- **Response (`200 OK`):**
```json
{
  "status": "ok",
  "data": [
    {
      "id": 1,
      "name": "متجر النخبة",
      "phone": "0912345678",
      "email": "shop@example.com",
      "status": "active",
      "notes": null,
      "createdAt": "2026-12-16T10:00:00.000Z",
      "updatedAt": "2026-12-16T10:00:00.000Z"
    }
  ]
}
```

---

### 2.2 Get Client by ID
- **Method & Path:** `GET /api/clients/:id`
- **Path Parameter:** `id` — positive integer.
- **Response (`200 OK`):**
```json
{
  "status": "ok",
  "data": {
    "id": 1,
    "name": "متجر النخبة",
    "phone": "0912345678",
    "email": "shop@example.com",
    "status": "active",
    "notes": null,
    "createdAt": "2026-12-16T10:00:00.000Z",
    "updatedAt": "2026-12-16T10:00:00.000Z"
  }
}
```

---

### 2.3 Create Client
- **Method & Path:** `POST /api/clients`
- **Request Body:**
```json
{
  "name": "متجر النخبة",
  "phone": "0912345678",
  "email": "shop@example.com",
  "status": "active",
  "notes": "ملاحظات إدارية"
}
```
  - `name` is required (non-empty string, max 191 chars).
  - `phone`, `email`, `status`, and `notes` are optional (`status` defaults to `'active'`).
- **Response (`201 Created`):**
```json
{
  "status": "ok",
  "data": {
    "id": 1,
    "name": "متجر النخبة",
    "phone": "0912345678",
    "email": "shop@example.com",
    "status": "active",
    "notes": "ملاحظات إدارية",
    "createdAt": "2026-12-16T10:00:00.000Z",
    "updatedAt": "2026-12-16T10:00:00.000Z"
  }
}
```

---

### 2.4 Update Client
- **Method & Path:** `PATCH /api/clients/:id`
- **Path Parameter:** `id` — positive integer.
- **Request Body:** At least one updatable field (`name`, `phone`, `email`, `status`, `notes`):
```json
{
  "status": "suspended",
  "notes": "تم إيقاف الحساب مؤقتاً"
}
```
- **Response (`200 OK`):**
```json
{
  "status": "ok",
  "data": {
    "id": 1,
    "name": "متجر النخبة",
    "phone": "0912345678",
    "email": "shop@example.com",
    "status": "suspended",
    "notes": "تم إيقاف الحساب مؤقتاً",
    "createdAt": "2026-12-16T10:00:00.000Z",
    "updatedAt": "2026-12-16T10:15:00.000Z"
  }
}
```

---

## 3. Error Responses

### 3.1 Validation Error / Invalid ID (`400 Bad Request`)
```json
{
  "status": "error",
  "message": "Validation failed",
  "errors": {
    "name": "name is required and must be a non-empty string",
    "email": "email format is invalid"
  }
}
```
For an invalid `:id` path parameter:
```json
{
  "status": "error",
  "message": "Invalid client ID"
}
```

### 3.2 Client Not Found (`404 Not Found`)
```json
{
  "status": "error",
  "message": "Client not found"
}
```

### 3.3 Unexpected Server Error (`500 Internal Server Error`)
Internal database errors and stack traces are logged server-side and never exposed to clients:
```json
{
  "status": "error",
  "message": "Internal server error"
}
```

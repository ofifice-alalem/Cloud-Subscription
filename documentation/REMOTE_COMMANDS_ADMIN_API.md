# Remote Commands Administrative API

Read-only administrative API for monitoring remote commands and their execution logs.

Base path: `/api/remote-commands`

## 1. `GET /api/remote-commands`

Returns a paginated list of remote commands ordered by `createdAt DESC, id DESC`, together with global summary statistics.

### Query Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `search` | string | `""` | Optional search by client name (substring) or numeric command ID. |
| `status` | string | — | Optional filter: `pending`, `delivered`, `executed`, `failed`. |
| `page` | integer | `1` | Positive integer (`>= 1`). |
| `pageSize` | integer | `10` | Positive integer (`1..100`). |

Invalid `status`, `page`, or `pageSize` values return `400`.

### Summary Statistics Behavior

The `stats` object (`total`, `pending`, `executed`, `failed`) is computed across **all** `remote_commands` rows in the database, independent of `search` or `status` filters. `total` at the top level of `data` reflects the count matching the current filters for pagination.

### Response (`200 OK`)

```json
{
  "status": "ok",
  "data": {
    "commands": [
      {
        "id": 1,
        "subscriptionId": 1,
        "clientId": 1,
        "clientName": "Client name",
        "domain": "example.com",
        "commandType": "sync_package",
        "status": "executed",
        "payload": {},
        "errorMessage": null,
        "sentAt": null,
        "deliveredAt": null,
        "executedAt": null,
        "createdAt": "2026-12-16T10:00:00.000Z"
      }
    ],
    "stats": {
      "total": 1,
      "pending": 0,
      "executed": 1,
      "failed": 0
    },
    "total": 1,
    "page": 1,
    "pageSize": 10
  }
}
```

## 2. `GET /api/remote-commands/:id`

Returns full details for a single remote command, its related client and subscription metadata (excluding `activationCode` and credentials), and all related `subscription_logs` ordered chronologically (`createdAt ASC, id ASC`).

### Response (`200 OK`)

```json
{
  "status": "ok",
  "data": {
    "id": 1,
    "subscriptionId": 1,
    "clientId": 1,
    "clientName": "Client name",
    "domain": "example.com",
    "commandType": "sync_package",
    "status": "executed",
    "payload": {},
    "errorMessage": null,
    "sentAt": null,
    "deliveredAt": null,
    "executedAt": null,
    "createdAt": "2026-12-16T10:00:00.000Z",
    "client": {
      "id": 1,
      "name": "Client name",
      "status": "active"
    },
    "subscription": {
      "id": 1,
      "domain": "example.com",
      "status": "active"
    },
    "logs": []
  }
}
```

### Error Responses

- `400 Bad Request`: Invalid query parameter or invalid command ID (`{ "status": "error", "message": "...", "errors"?: {...} }`).
- `404 Not Found`: Command does not exist (`{ "status": "error", "message": "Remote command not found" }`).
- `500 Internal Server Error`: Unexpected server error (`{ "status": "error", "message": "Internal server error" }`).

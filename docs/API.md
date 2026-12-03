# API Reference

Base URL: `/api`. All responses are JSON. Authenticated endpoints read the `ra_session`
httpOnly cookie and return `401` if it is missing or invalid; `403` if the role is not allowed.

## Auth

### `POST /api/auth/login`

```json
{ "email": "admin@bistro.dev", "password": "Admin@123" }
```

`200` sets the session cookie and returns the user. `401` for bad credentials, `400` for
invalid input.

```json
{ "user": { "id": "…", "name": "Admin", "email": "admin@bistro.dev", "role": "ADMIN" } }
```

### `POST /api/auth/logout`

Clears the session cookie. Always `200`.

### `GET /api/auth/me`

`200 { "user": … }` — or `401 { "user": null }` when signed out.

## Analytics

### `GET /api/analytics?days=30`

Auth required. `days` must be one of `7`, `30`, `90`, `365` (defaults to 30).

Returns one object with every aggregate the dashboard needs:

| Field | Description |
| --- | --- |
| `kpis` | revenue, cost, profit, margin %, orders, items sold, avg order value, cancellations, deltas vs the previous period |
| `trend` | `[{ date, revenue, orders }]` per day |
| `categories` | revenue, quantity and share per category |
| `types` | revenue, orders and share per channel (`DINE_IN`, `TAKEAWAY`, `DELIVERY`) |
| `topItems` | 6 best items by revenue |
| `lowItems` | 5 weakest items by revenue |
| `menuMatrix` | every sold item with `quantity`, `mixPct`, `marginPct`, `revenue`, `profit`, `quadrant` |
| `quadrantCounts` | `{ Star, Plowhorse, Puzzle, Dog }` |
| `heatmap` | `[{ dow, hour, orders }]` |
| `peakHours` | 4 busiest hours |
| `recentOrders` | 8 latest orders |

## Orders

### `GET /api/orders?status=&type=&search=`

Auth required. Returns the 60 most recent orders matching the filters, each with its line
items and total.

```json
{ "orders": [ { "id": "…", "orderNumber": 412, "type": "DINE_IN", "status": "COMPLETED",
  "total": 42.5, "itemCount": 4, "items": [ { "name": "Margherita Pizza", "quantity": 2 } ] } ] }
```

### `POST /api/orders`

Auth required.

```json
{
  "type": "DINE_IN",
  "tableId": "uuid-or-null",
  "customerName": "optional",
  "status": "COMPLETED",
  "items": [ { "menuItemId": "uuid", "quantity": 2 } ]
}
```

`201 { "order": { "id", "orderNumber", "total" } }`. Prices are copied from the menu at this
moment (snapshot). Inactive items are rejected with `400`.

### `PATCH /api/orders/:id`

Auth required.

```json
{ "status": "SERVED" }
```

Setting `COMPLETED` stamps `completedAt`; `CANCELLED` clears it and removes the order from all
revenue analytics.

## Menu

### `GET /api/menu-items?search=&categoryId=`

Auth required. Returns all items (active and retired) with their category.

### `POST /api/menu-items`

Requires `ADMIN` or `MANAGER`.

```json
{ "name": "Truffle Pizza", "categoryId": "uuid", "price": 18.5, "cost": 6.2,
  "description": "optional", "isActive": true }
```

`201 { "item": … }`. Rejects `cost > price`.

### `PATCH /api/menu-items/:id`

Requires `ADMIN` or `MANAGER`. Any subset of `name`, `description`, `categoryId`, `price`,
`cost`, `isActive`.

### `DELETE /api/menu-items/:id`

Requires `ADMIN` or `MANAGER`. If the item appears in any order line it is **deactivated**
(`retired: true`) rather than deleted, protecting sales history. Otherwise it is deleted.

## Categories

- `GET /api/categories` — auth required, includes item counts.
- `POST /api/categories` — `ADMIN`/`MANAGER`. Body: `{ name, description? }`. `409` on duplicate.

## Tables

- `GET /api/tables` — auth required. `{ tables: [{ id, label, capacity }] }`.

## Import preview

### `POST /api/v1/preview/imports`

Public (used by the sample workspace and the signed-in import page). `multipart/form-data` with
a single `file` field, CSV only, max 8 MB.

```json
{
  "fileName": "orders.csv",
  "headers": ["order_id", "ordered_at", "item_name", "quantity", "unit_price"],
  "rows": [["10482", "2026-12-03 12:42", "Truffle Mushroom Pasta", "2", "1700"]],
  "rowCount": 5
}
```

Returns `400` for a missing file, an empty file, a non-CSV name, an unclosed quoted field, or a
file with no data rows. Nothing is written to the database — this endpoint only inspects the file.

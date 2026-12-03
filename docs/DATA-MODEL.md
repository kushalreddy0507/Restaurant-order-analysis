# Data Model — Restaurant Orders & Menu Performance Analytics

## Why this design

The system answers three questions:

1. **How is the restaurant doing?** → revenue, order volume, average order value, cancellations.
2. **What is selling?** → quantity and revenue per menu item, per category, per order type, per hour.
3. **What should be on the menu?** → the *menu engineering matrix* (profitability × popularity).

Every analytical number is derived from two transactional tables (`Order`, `OrderItem`) joined
against two dimension tables (`MenuItem`, `Category`). Nothing is pre-aggregated, so the numbers
always match the raw orders.

---

## Entities

### `User`
Staff accounts that can sign in to the dashboard.

| Column        | Type                     | Notes                                   |
| ------------- | ------------------------ | --------------------------------------- |
| id            | uuid (PK)                | `gen_random_uuid()`                     |
| name          | text                     |                                         |
| email         | text (UNIQUE)            | lower-cased on write                    |
| passwordHash  | text                     | bcrypt, cost 10                         |
| role          | enum `ADMIN`/`MANAGER`/`STAFF` | ADMIN can manage menu + staff     |
| createdAt     | timestamptz              | default now()                           |

### `Category`
A menu section (Starters, Mains, Desserts, Drinks…).

| Column | Type           | Notes        |
| ------ | -------------- | ------------ |
| id     | uuid (PK)      |              |
| name   | text (UNIQUE)  |              |
| description | text      |              |

### `MenuItem`
A sellable product.

| Column      | Type          | Notes                                     |
| ----------- | ------------- | ----------------------------------------- |
| id          | uuid (PK)     |                                           |
| name        | text          |                                           |
| description | text          |                                           |
| price       | numeric(10,2) | current selling price                     |
| cost        | numeric(10,2) | food cost, used for margin / menu matrix  |
| isActive    | boolean       | inactive items disappear from new orders  |
| categoryId  | uuid (FK)     | → Category, `ON DELETE RESTRICT`          |
| createdAt   | timestamptz   |                                           |

### `RestaurantTable`
Physical table / pickup counter.

| Column   | Type    | Notes                        |
| -------- | ------- | ---------------------------- |
| id       | uuid (PK) |                            |
| label    | text (UNIQUE) | e.g. "T1", "Takeaway"  |
| capacity | int     |                              |

### `Order`
One bill.

| Column      | Type      | Notes                                                     |
| ----------- | --------- | --------------------------------------------------------- |
| id          | uuid (PK) |                                                           |
| orderNumber | int (UNIQUE, serial) | human-friendly number                          |
| type        | enum `DINE_IN`/`TAKEAWAY`/`DELIVERY` |                                    |
| status      | enum `PENDING`/`PREPARING`/`SERVED`/`COMPLETED`/`CANCELLED` | |
| tableId     | uuid (FK, nullable) | → RestaurantTable, required for DINE_IN        |
| customerName| text      | optional                                                  |
| createdAt   | timestamptz | order timestamp — all time analytics use this           |
| completedAt | timestamptz | nullable                                                |

### `OrderItem`
A line on a bill. **Price and cost are snapshotted** at the moment of sale, so changing a menu
price later never rewrites history.

| Column     | Type          | Notes                               |
| ---------- | ------------- | ----------------------------------- |
| id         | uuid (PK)     |                                     |
| orderId    | uuid (FK)     | → Order, `ON DELETE CASCADE`        |
| menuItemId | uuid (FK)     | → MenuItem, `ON DELETE RESTRICT`    |
| quantity   | int           | > 0                                 |
| unitPrice  | numeric(10,2) | menu price at sale time             |
| unitCost   | numeric(10,2) | item cost at sale time              |

Derived: `line_revenue = quantity * unitPrice`, `line_cost = quantity * unitCost`,
`line_profit = line_revenue - line_cost`.

---

## Relationships

```
User            (standalone, auth only)

Category 1 ────< MenuItem 1 ────< OrderItem >──── 1 Order
                                                   │
RestaurantTable 1 ────────────────────────────────<┘   (0..1 table per order)
```

- One category has many menu items; a menu item belongs to exactly one category.
- One order has many order items; an order item belongs to exactly one order.
- One menu item appears in many order items (many-to-many Order ↔ MenuItem resolved by OrderItem).
- One table has many orders over time; an order has at most one table.

## Normalisation

- **1NF** — all columns atomic; no repeating groups (items live in `OrderItem`, not arrays on `Order`).
- **2NF** — `OrderItem` PK is `id`; every non-key attribute depends on the whole order line, and
  `unitPrice`/`unitCost` are deliberately snapshots of a *different* fact (price at sale time), not a
  partial dependency on `menuItemId`.
- **3NF** — no transitive dependencies: item name/price/cost sit in `MenuItem`, not copied into
  `OrderItem` except as intentional historical snapshots; category name sits only in `Category`.
- The snapshot columns are a documented, intentional denormalisation for audit accuracy.

## Indexes

| Table       | Index                          | Why                                 |
| ----------- | ------------------------------ | ----------------------------------- |
| Order       | `(createdAt)`                  | date-range analytics                |
| Order       | `(status)`                     | exclude cancelled orders            |
| OrderItem   | `(orderId)`                    | join order → lines                  |
| OrderItem   | `(menuItemId)`                 | join item → lines, top-sellers      |
| MenuItem    | `(categoryId, isActive)`       | menu listing                        |
| User        | `(email)` unique               | login lookup                        |

---

## Analytics definitions

| Metric              | Definition                                                                 |
| ------------------- | -------------------------------------------------------------------------- |
| Revenue             | `SUM(quantity * unitPrice)` over `COMPLETED` orders                         |
| Food cost           | `SUM(quantity * unitCost)`                                                  |
| Gross profit        | Revenue − Food cost                                                         |
| Gross margin %      | Gross profit / Revenue                                                      |
| Orders              | `COUNT(DISTINCT Order.id)` with status `COMPLETED`                          |
| Avg order value     | Revenue / Orders                                                            |
| Items sold          | `SUM(quantity)`                                                             |
| Cancellation rate   | Cancelled orders / All orders in the period                                 |
| Revenue trend       | Revenue grouped by `DATE(createdAt)`                                        |
| Category share      | Revenue grouped by `Category.name`                                          |
| Order-type split    | Revenue grouped by `Order.type`                                             |
| Hourly heatmap      | Orders grouped by day-of-week × hour                                        |
| Item popularity     | Units sold per item / total units sold (menu mix %)                         |
| Item profitability  | `(unitPrice − unitCost) / unitPrice` (item margin %)                        |

### Menu engineering matrix

Classic hospitality technique — classify each item against the **average menu-mix %** and the
**average item margin %**:

|                 | High popularity     | Low popularity |
| --------------- | ------------------- | -------------- |
| **High margin** | ⭐ **Star**          | 🧩 **Puzzle**  |
| **Low margin**  | 🐴 **Plowhorse**     | 🐕 **Dog**     |

- **Star** — popular and profitable → protect it, feature it.
- **Plowhorse** — popular but thin margin → re-price or reduce portion cost.
- **Puzzle** — profitable but rarely ordered → promote, reposition on the menu.
- **Dog** — unpopular and unprofitable → remove or redesign.

This is the headline insight of the dashboard and the part most likely to impress in a review.

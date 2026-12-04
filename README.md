# Restaurant Studio: Orders and Menu Performance Analytics

Restaurant Studio manages four restaurant outlets in one workspace. Staff manage menus,
customers, orders, and payments. Managers and administrators can view analytics for one outlet
or the whole group.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Next.js 15, TypeScript, Tailwind CSS, Recharts |
| REST backend | Node.js 20+, Express, TypeScript, Zod validation |
| Database | PostgreSQL 14+ with Prisma for transactions and parameterized SQL analytics |
| Hosting | Separate Vercel Next.js web and Express API projects |

Every dashboard aggregate is calculated in PostgreSQL. The API serializes SQL results for the
React views; it does not calculate analytics in application code.

## Features

- Four seeded outlets and one combined “Restaurant Studio (All)” view.
- CRUD endpoints for restaurants, menu items, categories, customers, orders, and payments.
- Orders contain multiple item snapshots and a calculated total. Payments record cash, card, or
  UPI with pending, paid, failed, or refunded status.
- SQL analytics for paid revenue, order counts, best-selling and highest-revenue items, rarely
  ordered items (including zero-sale menu items), weekday/date sales, category popularity,
  monthly revenue, top customers, and outlet revenue/order shares.
- Responsive dashboards with outlet and date filters, KPI cards, charts, and ranked tables.
- Seed script creates 4 outlets, 8 categories, 15 menu items per outlet, 60 customers, and 600
  sample orders across 90 days. It is idempotent and adds no duplicate sample orders on reruns.

## Build stages

1. **Schema:** `prisma/schema.prisma` defines the normalized relational model and indexes;
   `prisma/migrations/` contains deployable PostgreSQL migrations. A generated full DDL reference
   is in [`docs/restaurant-studio-schema.sql`](docs/restaurant-studio-schema.sql).
2. **Seed data:** `prisma/seed-studio.ts` inserts the four outlets, catalog, demo users, and
   600 repeatable sample orders and payment records.
3. **SQL analytics:** the Express analytics routes use parameterized PostgreSQL SQL. The
   standalone reference queries are in [`docs/analytics-queries.sql`](docs/analytics-queries.sql).
4. **API:** `backend/src/app.ts` mounts authenticated CRUD and analytics routes under `/api/v1`.
5. **UI:** `components/management/StudioAnalyticsSection.tsx` provides outlet/date selection,
   summary cards, charts, comparison, and analytics tables.

## Local setup

Requirements: Node.js 20+, PostgreSQL 14+, and npm.

```bash
npm ci
npm ci --prefix backend
Copy-Item .env.example .env
```

Set `DATABASE_URL` to the PostgreSQL database and set `AUTH_SECRET` to a random value with at
least 32 characters. The optional `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` can be separate
random values; when omitted, the API derives separate signing keys from `AUTH_SECRET`.

For a new empty database, apply the migrations and seed it:

```bash
npm run db:migrate
npm run db:seed
```

If upgrading an older local database created with `prisma db push`, baseline the three existing
migrations once, then deploy the new migration:

```bash
npx prisma migrate resolve --applied 202612030000_initial
npx prisma migrate resolve --applied 202612030001_ordering_roles
npx prisma migrate resolve --applied 202612030002_ordering_models
npm run db:migrate
npm run db:seed
```

Start the frontend and API in separate terminals from the repository root:

```bash
npm run dev
npx tsx backend/src/server.ts
```

Open <http://localhost:3000>. The local API listens on port 4100. Demo credentials created by the
seed in development are:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@mise.demo` | `Admin@123` |
| Manager | `manager@mise.demo` | `Manager@123` |
| Staff | `staff@mise.demo` | `Staff@123` |
| Customer | `customer@mise.demo` | `Customer@123` |

Set `RESTAURANT_UTC_OFFSET` if outlet sales days use a timezone other than `+05:30`.

## Deploy to Vercel

The web Vercel project uses the repository root. The API Vercel project uses `backend/` as its
root. The Next.js app proxies `/api/v1/*` to the API project so browser requests stay same-origin.
The API origin defaults to `https://restaurant-order-analysis-api.vercel.app`; set
`RESTAURANT_API_ORIGIN` in the web project's environment if that project URL changes.

Configure `DATABASE_URL` and a random `AUTH_SECRET` (at least 32 characters) in the API project's
Production environment. Set `FRONTEND_URL` to the public web URL for password-reset links and
cross-origin tooling. Clear any `NEXT_PUBLIC_API_BASE_URL` override so the browser uses the
same-origin proxy.

The API project's Production build command runs `npm run db:generate && npm run db:migrate && npm run build`.
This applies pending migrations once, then idempotently seeds the Restaurant Studio sample dataset
and compiles the API. Production seeding never creates demo accounts with default passwords; if
their `SEED_*_PASSWORD` values are absent, existing demo users are left alone and missing ones are
skipped. Preview and local builds skip the production seed. Do not add a second migration call to
the build script.

To create production demo accounts and sample data, run the seed with production-only password
environment variables set (`SEED_ADMIN_PASSWORD`, `SEED_MANAGER_PASSWORD`,
`SEED_STAFF_PASSWORD`, and `SEED_CUSTOMER_PASSWORD`). The seed refuses to create demo accounts
with the development passwords in production.

## API

All routes below are under `/api/v1`. Mutations validate input and use parameterized Prisma
queries. Admins and managers can access studio analytics.

| Route | Purpose |
| --- | --- |
| `GET /analytics/summary?restaurant_id=&from=&to=` | Paid revenue, order count, and average paid order value |
| `GET /analytics/studio?restaurant_id=&from=&to=` | One-call dashboard data for all required metrics |
| `GET /analytics/top-items` | Best-selling items by quantity |
| `GET /analytics/revenue-by-item` | Menu-item revenue ranking |
| `GET /analytics/rare-items?limit=10` | Bottom items, including zero paid sales |
| `GET /analytics/sales-by-day` | Sales by calendar date and weekday; peak date/weekday |
| `GET /analytics/popular-category` | Category ranking by quantity and revenue |
| `GET /analytics/revenue-breakdown` | Paid revenue summary plus daily/monthly data |
| `GET /analytics/top-customers` | Customers ranked by non-cancelled order count and paid spend |
| `GET /analytics/outlet-comparison` | Four outlets side by side with revenue/order shares |
| `/restaurants`, `/categories`, `/customers`, `/payments` | Entity CRUD routes |
| `/orders`, `/admin/menu`, `/restaurants/:id/menu` | Orders and outlet menu management |

Omit `restaurant_id` for the combined Restaurant Studio view. Provide it to scope the metrics to
one outlet. `from` and `to` use `YYYY-MM-DD`; the end date is inclusive in the API. Analytics
count non-cancelled orders, and include revenue only where PAID payments cover the order total.
Average order value uses paid revenue divided by fully paid orders.

## ER diagram

```mermaid
erDiagram
  RESTAURANT ||--o{ MENU_ITEM : offers
  CATEGORY ||--o{ MENU_ITEM : classifies
  RESTAURANT ||--o{ ORDER : receives
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ ORDER_ITEM : contains
  MENU_ITEM ||--o{ ORDER_ITEM : sold_as
  ORDER ||--o{ PAYMENT : settled_by

  RESTAURANT {
    uuid restaurant_id PK
    string name
    string location
    string phone
  }
  CATEGORY {
    uuid category_id PK
    string name UK
  }
  MENU_ITEM {
    uuid item_id PK
    uuid restaurant_id FK
    uuid category_id FK
    string name
    decimal price
    boolean is_available
  }
  CUSTOMER {
    uuid customer_id PK
    string name
    string phone UK
    string email UK
  }
  ORDER {
    uuid order_id PK
    uuid restaurant_id FK
    uuid customer_id FK
    timestamp order_date
    string status
    decimal total_amount
  }
  ORDER_ITEM {
    uuid order_item_id PK
    uuid order_id FK
    uuid item_id FK
    int quantity
    decimal unit_price
  }
  PAYMENT {
    uuid payment_id PK
    uuid order_id FK
    decimal amount
    string method
    string payment_status
    timestamp payment_date
  }
```

The complete existing application schema also includes authentication, reservations, refunds,
tables, and inventory records. The SQL DDL reference covers those related tables as well.

## Verification commands

```bash
npx prisma validate
npm run db:migrate
npm run db:seed
npm run build
npm run build --prefix backend
```

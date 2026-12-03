# Mise — Restaurant Orders & Menu Performance Analytics

A full-stack analytics dashboard for a restaurant: record orders, manage the menu, and turn
raw sales into decisions — revenue trends, margins, category mix, peak hours and a
**menu-engineering matrix** that classifies every dish as a ⭐ Star, 🐴 Plowhorse, 🧩 Puzzle
or 🐕 Dog.

Built as a database-systems project: a normalised PostgreSQL schema, a documented set of SQL
analytics queries, JWT authentication with roles, and a deployable Next.js app.

| | |
| --- | --- |
| **Frontend** | Next.js 15 (App Router), React 19, Tailwind CSS v4, Recharts |
| **Backend** | Next.js Route Handlers (REST API), Zod validation |
| **Database** | PostgreSQL + Prisma ORM (raw SQL for analytics) |
| **Auth** | JWT (HS256, `jose`) in an httpOnly cookie, bcrypt password hashing, role-based access |
| **Deploy** | Vercel + Neon Postgres |

---

## Features

- **Dashboard** — revenue, orders, average order value, gross margin, food cost, cancellation
  rate, revenue trend, category donut, channel split, busiest hours, recent orders.
- **Orders** — filter/search, build an order from the live menu, pick a table or channel, and
  move it through `PENDING → PREPARING → SERVED → COMPLETED` (or `CANCELLED`).
- **Menu** — create, edit, retire and reactivate items; prices, food cost and margin at a glance.
  Items with sales history are **retired instead of deleted**, so history stays intact.
- **Menu insights** — popularity vs profitability scatter plot, quadrant counts, and a ranked
  item table with units, menu mix %, margin %, revenue and profit.
- **Auth** — login/logout, protected routes via middleware, `ADMIN` / `MANAGER` / `STAFF` roles.
  Only admins and managers can change the menu.
- **Public preview** — `/preview` is a sample dashboard (illustrative figures, no database) that
  shows the intended product to anyone opening the site; its banner links to the real sign-in.
- **Import center** — `/imports` (and the public `/preview/imports`) accepts a CSV, detects its
  headers and row count, previews the first rows and suggests a column mapping. Parsing is done
  server-side in `lib/server/modules/imports`; persistence is the next step.

---

## Quick start (local)

**Requirements:** Node.js 20+, PostgreSQL 14+ (or a free Neon database).

```bash
# 1. install
npm install

# 2. configure
cp .env.example .env
#   edit .env  →  DATABASE_URL and AUTH_SECRET
#   generate a secret: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. create tables + demo data (~90 days of orders)
npm run db:push
npm run db:seed

# 4. run
npm run dev
```

Open <http://localhost:3000> and sign in.

### Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@bistro.dev` | `Admin@123` |
| Manager | `manager@bistro.dev` | `Manager@123` |
| Staff | `staff@bistro.dev` | `Staff@123` |

> Change or remove these before using the app for anything real.

---

## Deploy to Vercel

1. **Create a Postgres database** — [Neon](https://neon.tech) free tier is enough. Copy the
   pooled connection string (it ends with `?sslmode=require`).
2. **Push this repo to GitHub**, then import it in Vercel.
3. **Add environment variables** in Vercel → Project → Settings → Environment Variables:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | your Neon connection string |
   | `AUTH_SECRET` | 32+ random characters |

4. **Deploy.** The build runs `prisma generate && next build` automatically.
5. **Create the schema and seed data once**, from your machine, pointing at the production DB:

   ```bash
   DATABASE_URL="postgresql://…neon.tech/neondb?sslmode=require" npx prisma db push
   DATABASE_URL="postgresql://…neon.tech/neondb?sslmode=require" npm run db:seed
   ```

   Then open the deployed URL and log in with the demo admin account.

To redeploy after schema changes: `npx prisma db push` against production, then push to GitHub.

---

## Project structure

```
app/
  (app)/                  protected area (sidebar shell)
    dashboard/page.tsx
    orders/page.tsx
    menu/page.tsx
    insights/page.tsx
  api/
    auth/login|logout|me  session endpoints
    analytics             all dashboard aggregates in one call
    orders                list / create / update status
    menu-items            CRUD (retire instead of delete)
    categories, tables
  login/page.tsx          sign-in screen
  globals.css             design tokens + base components
components/               UI, charts, and the four main views
lib/
  analytics.ts            SQL analytics queries + menu-engineering logic
  auth.ts                 JWT sign/verify (edge-safe)
  session.ts              server-side session helpers
  prisma.ts               Prisma client singleton
middleware.ts             route protection
prisma/
  schema.prisma           data model
  seed.ts                 90 days of realistic demo data
docs/
  DATA-MODEL.md           ER model, normalisation, metric definitions
  API.md                  REST API reference
```

---

## How the analytics work

Every number comes from two transactional tables (`Order`, `OrderItem`) joined to the menu
dimensions, so the dashboard can never drift from the underlying orders.

- `OrderItem` stores **price and cost snapshots** at sale time. Changing a menu price later does
  not rewrite yesterday's revenue.
- Revenue counts **`COMPLETED` orders only**; cancellations are reported separately.
- **Menu mix %** = units sold of an item ÷ total units sold.
- **Item margin %** = (sell price − food cost) ÷ sell price.
- The **menu-engineering matrix** splits items at the average menu mix and average margin:

  |                 | High popularity | Low popularity |
  | --------------- | --------------- | -------------- |
  | **High margin** | ⭐ Star         | 🧩 Puzzle      |
  | **Low margin**  | 🐴 Plowhorse    | 🐕 Dog         |

Full schema, keys, indexes and metric definitions: [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md).
API reference: [`docs/API.md`](docs/API.md).

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | start the dev server |
| `npm run build` | generate Prisma client and build for production |
| `npm start` | serve the production build |
| `npm run db:push` | sync `schema.prisma` to the database |
| `npm run db:seed` | wipe and reseed demo data |
| `npm run db:studio` | open Prisma Studio to browse tables |

---

## Security notes

- Passwords are hashed with bcrypt (cost 10); plaintext is never stored.
- Sessions are signed JWTs in an `httpOnly`, `SameSite=Lax`, `Secure`-in-production cookie,
  expiring after 8 hours.
- Login compares against a dummy hash when the email is unknown, so response time does not
  reveal which accounts exist.
- Every API route re-checks the session server-side; middleware protection is a UX layer, not
  the only gate.
- Menu mutations require `ADMIN` or `MANAGER`.

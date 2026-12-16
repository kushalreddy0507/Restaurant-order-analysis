# Restaurant Management

The current Mise management app is the authenticated Next.js interface backed by the Express API and PostgreSQL. This replaces the earlier localStorage-only demo description that used to live here.

## Run locally

Requirements: Node.js 20+, npm, and PostgreSQL 14+.

```powershell
npm ci
npm ci --prefix backend
```

Set `DATABASE_URL` to a local development database and configure `AUTH_SECRET` (at least 32 characters). The API can use separate `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values. For a new database, run:

```powershell
npm run db:migrate
npm run db:seed
```

Start the two services in separate terminals from the repository root:

```powershell
npm run dev
npm --prefix backend run dev
```

The web app is at <http://localhost:3000>; the API listens on port 4100. Keep development and QA database URLs separate from production.

## Current customer and manager flows

- Customers create accounts, sign in, browse a branch menu, choose dine-in/takeaway/delivery, place orders, reserve tables, save favourites, and submit recipe suggestions.
- Managers and admins use Revenue & Analytics, Manage Studio, and Orders & Payments. Staff and managers can update service activity according to their role.
- Customer menu orders contain menu-item IDs and quantities. The API reads prices from PostgreSQL and calculates totals.
- Reservations use 90-minute slots, table capacity, overlap checks, and the reservation time window enforced by the app.

For the full page and API inventory, database tables, exact controls, test coverage, and QA results, see [E2E QA report](E2E-QA-REPORT.md) and [UI controls inventory](QA-UI-CONTROLS.md).

# Mise ordering API and authentication

The ordering experience now uses a separate Express API backed by PostgreSQL and Prisma. The existing Next.js analytics API remains in place for its original dashboard. The ordering frontend calls the Express service at `NEXT_PUBLIC_API_BASE_URL` and sends the short-lived access token as a bearer token.

## Local setup

Requirements: Node.js 20+, npm, and Docker Desktop or a PostgreSQL 14+ server.

1. Install the Next.js and API dependencies:

   ```bash
   npm install
   npm install --prefix backend
   ```

2. Copy `backend/.env.example` to `backend/.env`. Set distinct random values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (32 or more characters), and set the frontend origin. For local Docker Postgres, the example database URL is ready to use.

3. Start PostgreSQL:

   ```bash
   docker compose -f backend/docker-compose.yml up -d postgres
   ```

4. Apply the migrations and seed the restaurant menu, tables, example orders, and local CUSTOMER, STAFF, and ADMIN accounts:

   ```bash
   npm --prefix backend run db:generate
   npm --prefix backend run db:migrate
   npm --prefix backend run db:seed
   ```

5. Set `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4100/api/v1` in the Next.js `.env.local` file. This value is public configuration; never put secrets in a `NEXT_PUBLIC_` variable.

6. Start two terminals:

   ```bash
   npm run dev
   ```

   ```bash
   npm --prefix backend run dev
   ```

Open `http://127.0.0.1:3000/management`. Swagger UI is at `http://127.0.0.1:4100/api-docs`; the OpenAPI JSON is at `/api-docs/openapi.json`.

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@mise.demo` | `Admin@123` |
| Staff | `staff@mise.demo` | `Staff@123` |
| Customer | `customer@mise.demo` | `Customer@123` |

The seed script accepts `SEED_ADMIN_PASSWORD`, `SEED_STAFF_PASSWORD`, and `SEED_CUSTOMER_PASSWORD` overrides. These demo credentials are for local development only. If upgrading a database created from the repository’s original Prisma schema, first verify that it matches that schema, then mark the baseline as already applied with `npx prisma migrate resolve --applied 202612030000_initial --schema prisma/schema.prisma`; after that, run the new migrations with `npm --prefix backend run db:migrate`. Do not mark the baseline as applied if the existing schema differs.

## Authentication model

- Registration always creates a `CUSTOMER`; role changes are never accepted from a public request body.
- Login returns a 15-minute signed access token in JSON. The React API client holds it in memory and attaches it as `Authorization: Bearer …`.
- The 7-day refresh JWT is stored only as an httpOnly cookie, hashed in `RefreshToken`, rotated on refresh, and revoked on logout. Set `COOKIE_SAME_SITE=none` with HTTPS when frontend and API are cross-site; production cookies must be secure.
- Password reset tokens are random, stored as SHA-256 digests, single-use, and expire after 15 minutes. Configure SMTP values in `backend/.env` for delivery. The API keeps forgot-password responses generic to prevent email discovery.
- All protected API handlers check the user's current database role; the frontend route guard is only a user experience layer.

## API routes

All routes are prefixed with `/api/v1`. Protected routes require a bearer access token unless a refresh cookie is explicitly used.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Create a customer account |
| POST | `/auth/login` | Public, rate limited | Sign in and rotate session pair |
| POST | `/auth/refresh` | Refresh cookie | Rotate refresh token and return access token |
| POST | `/auth/logout` | Refresh cookie | Revoke current refresh token |
| GET | `/auth/me` | Signed in | Return current user |
| POST | `/auth/forgot-password` | Public, rate limited | Send a 15-minute reset link |
| POST | `/auth/reset-password` | Reset token | Set a new password |
| GET | `/restaurants` | Signed in | Paginated restaurant list |
| POST | `/restaurants` | Admin/Manager | Create an outlet |
| GET | `/restaurants/:id` | Signed in | Restaurant details |
| PATCH / DELETE | `/restaurants/:id` | Admin/Manager for edits, Admin for deletion | Edit an outlet or delete one without order history |
| GET / POST | `/categories` | Signed in for reads, Admin/Manager for creation | List and create menu categories |
| PATCH / DELETE | `/categories/:id` | Admin/Manager for edits, Admin for deletion | Edit a category or delete one that has no menu items |
| GET / POST | `/customers` | Admin/Manager | Search, list, and create customers |
| PATCH / DELETE | `/customers/:id` | Admin/Manager for edits, Admin for deletion | Edit customer details or delete a customer without order history |
| GET | `/restaurants/:id/menu` | Signed in | Filter menu by category, veg, price, and search |
| GET | `/restaurants/:id/tables` | Signed in | Active tables for reservation UI |
| GET | `/menu/favourites-by-customers?restaurantId=` | Signed in | Best-ordered items |
| GET | `/menu/specials?restaurantId=` | Signed in | Chef/restaurant specials |
| GET / POST | `/favourites` | Signed in | List or save the current user's favourites |
| DELETE | `/favourites/:menuItemId` | Signed in | Remove a favourite |
| GET | `/tables/availability` | Signed in | Check table capacity and 90-minute conflicts |
| GET / POST | `/reservations` | Signed in | List bookings or reserve a table |
| PATCH / DELETE | `/reservations/:id` | Owner or staff | Modify, check in, complete, or cancel a booking |
| POST | `/orders` | Signed in | Place an order and deduct stock atomically |
| GET | `/orders/me` | Signed in | List the caller's orders |
| GET | `/orders` | Signed in | Paginated orders; customers are limited to their own |
| GET | `/orders/:id` | Owner or staff | Read one order |
| GET / PATCH | `/orders/:id/items` | Owner or staff | List or replace the lines of an eligible order |
| PATCH | `/orders/:id/status` | Customer cancellation or staff | Advance status or cancel and restock |
| DELETE | `/orders/:id` | Owner or staff | Cancel and restock while retaining the order and payment history |
| GET / POST | `/payments` | Signed in, staff confirms payment | List payments or record a cash, card, or UPI payment |
| PATCH | `/payments/:id/status` | Staff/Admin/Manager | Change payment settlement status |
| DELETE | `/payments/:id` | Admin/Manager | Remove a pending or failed payment |
| GET | `/orders/queue?restaurantId=` | Signed in | FIFO queue and ETA |
| POST | `/orders/:id/refund` | Customer | Request full or per-item refund |
| GET | `/refunds` | Admin | Review pending refunds |
| PATCH | `/refunds/:id` | Admin | Approve/reject; approval updates net sales and restores stock |
| GET | `/analytics/summary` | Admin | Gross revenue, refunds, net revenue, order count |
| GET | `/analytics/revenue-by-item` | Admin | Item sales and net revenue |
| GET | `/analytics/refunds-by-item` | Admin | Refund amount/count by item |
| GET | `/analytics/top-items` | Admin | Top 10 items by sold quantity |
| GET | `/analytics/revenue-timeline` | Admin | Revenue by day |
| GET | `/analytics/stock` | Admin | Opening, sold, remaining, cost, low-stock flag |
| GET / POST | `/admin/tables` | Staff/Admin | List or create restaurant tables |
| PATCH / DELETE | `/admin/tables/:id` | Staff/Admin | Edit or deactivate a table |
| GET / POST | `/admin/menu-items` | Admin/Manager | List all menu items or filter by `restaurantId`, or create an item |
| PATCH / DELETE | `/admin/menu-items/:id` | Admin/Manager | Edit, archive, or restore menu items |
| PATCH | `/admin/menu-items/:id/stock` | Admin/Manager | Adjust inventory with an audit record |
| POST | `/events/token` | Signed in | Mint a 60-second SSE subscription token |
| GET | `/events/stream?token=` | Event token | Stream order status and queue changes |
| GET | `/health` | Public | API liveness |

Studio Analytics endpoints accept `restaurant_id`, `from`, and `to`. Omit `restaurant_id` for all outlets. The Operations dashboard accepts `restaurantId`, `from`, `to`, and `mode=ALL|DINE_IN|ONLINE`. List endpoints accept `page` and `limit`. JSON errors use `{ "error": { "code", "message", "details?" } }` and appropriate 4xx/5xx status codes.

## Manage Studio

Administrators and managers can open `/management/workspace` from **Manage Studio** to edit outlets, menu items, categories, and customers. In **My Orders**, they can look up an existing customer when placing an order. Staff can record and settle payments for the selected outlet from the same page.

Once the sample orders have been installed, later seed runs preserve the edited catalog and customer records.

To edit order lines, send `expectedItems` with the IDs and quantities from the list response. Send `items` with the desired `menuItemId` and `quantity` for each line. Include `id` to retain an existing line and its recorded price. Omit `id` to add a line. Leave an existing line out to remove it. Keep at least one line, or cancel the order. Line edits are permitted before preparation and settlement, with stock, order total, and the matching pending checkout payment updated in one transaction. A stale order snapshot returns HTTP 409.

## Reservations, stock, and refunds

- Availability uses a 90-minute slot, restaurant-local time using `RESTAURANT_UTC_OFFSET`, party capacity, and overlapping active bookings.
- Reservation creation locks the selected table row and checks overlap inside a serializable transaction; the database also prevents duplicate `(tableId, startAt)` bookings. A background task moves unseated `RESERVED` bookings to `NO_SHOW` 15 minutes after the reservation start.
- Dine-in order creation requires an active reservation and its table. Online orders require `TAKEAWAY` or `DELIVERY` subtype.
- Stock deduction uses a conditional database update inside the order transaction; every deduction, purchase, cancellation restock, and approved refund restock creates a `StockLog` row.
- Customer cancellation is allowed only before preparation. Staff may cancel active orders. Refund requests do not change inventory or net revenue until an admin approves them.
- Online orders are ordered by `(createdAt, orderNumber)`. Only the oldest active online order can move from `PLACED` to `PREPARING`.

## Docker

Copy the backend env example, then run `docker compose -f backend/docker-compose.yml up --build`. The API container applies checked-in Prisma migrations before listening. Seed demo restaurants and accounts once with `npm --prefix backend run db:seed` after the database is healthy.

## Tests

Run the requested backend unit tests with:

```bash
npm --prefix backend test
```

The default suite covers bcrypt password hashing/token digest behavior, reservation overlap and 90-minute boundaries, and stock deduction validation. PostgreSQL integration checks exercise account creation, overlapping reservation rejection, and transactional stock deduction. For a disposable restaurant_test database, set PowerShell variables TEST_DATABASE_URL and DATABASE_URL to its connection string, set RUN_DB_INTEGRATION_TESTS=true, run npm --prefix backend run db:migrate, then run npm --prefix backend run test:integration. The test creates and removes uniquely named records; never point it at production or a database with valuable data.

## Repository references

- Express source and API package: `backend/`
- Prisma schema and migrations: `prisma/`
- Restaurant JSON seed input: `lib/management/sample-data.json`
- Axios client and auth provider: `lib/management/api-client.ts`, `components/auth/`
- Postman collection: `backend/docs/postman_collection.json`


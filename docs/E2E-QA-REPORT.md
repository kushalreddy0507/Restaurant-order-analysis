# Restaurant Studio QA report

## Stack and local run

| Layer | Technology |
| --- | --- |
| Web | Next.js 15, React 19, TypeScript, Tailwind CSS, Recharts |
| API | Node.js, Express, TypeScript, Zod |
| Auth | bcryptjs password hashes, signed access tokens, rotating refresh tokens |
| Database | PostgreSQL 17 for QA; Prisma 6 for schema, migrations, and transactions |

Install from the repository root with `npm ci` and `npm ci --prefix backend`. Point `DATABASE_URL` at a local development database, then run `npm run db:migrate` and `npm run db:seed`. Start `npm run dev` and `npm --prefix backend run dev` in separate terminals. The web app listens on port 3000 and the API on port 4100. Do not use the production database URL for local tests or builds; the API build command runs migrations.

## Pages

The root route `/` redirects to `/management/entry`.

| Page route | Purpose |
| --- | --- |
| `/management/entry` | Public Mise landing page, links, login chooser |
| `/management/sign-in` | Customer sign-in; `?next=/management/manager` selects manager sign-in |
| `/management/register` | Customer account registration |
| `/management/forgot-password` | Request a password reset |
| `/management/reset-password` | Set a password from a reset token |
| `/management` | Customer welcome, shopping/recipe/event discovery, branch selection, menu and ordering |
| `/management/manager-entry` | Manager demo code and live manager sign-in entry |
| `/management/manager` | Live manager analytics, studio management, orders and payments |
| `/management/analytics` | Analytics workspace |
| `/management/workspace` | Management workspace |
| `/login` | Earlier analytics-app login route |
| `/dashboard` | Earlier analytics dashboard |
| `/menu` | Earlier menu editor |
| `/orders` | Earlier order ledger/editor |
| `/insights` | Earlier analytics view |
| `/imports` | Earlier CSV import center |
| `/preview` | Read-only preview dashboard |
| `/preview/imports` | Read-only import preview |

The Next build also emits the shared not-found page and `/icon.svg`. The `(app)` route group shares a protected layout and loading state across `/dashboard`, `/menu`, `/orders`, `/insights`, and `/imports`.

## Buttons, forms, and other controls

The static TSX inventory is in [QA-UI-CONTROLS.md](QA-UI-CONTROLS.md). It records each JSX control source location and its visible or accessible label. It finds 136 button nodes, 13 form nodes, 33 inputs, 26 selects, one textarea, and 22 anchors. Repeated controls inside menu, table, order, and customer lists are rendered once per matching data row, so runtime counts vary with data.

Main flow controls by screen:

- **Landing and account access:** language, cart, search, Login, navigation open/close, Customer/Manager choice, sign in, sign out, create account, show/hide password, forgot password, reset link, and account switching.
- **Customer discovery:** section links for Shop, Recipes, Events, Your Mise, and Branches; merchandise filters All/Wear/Kitchen/Gifts and Save gift idea; recipe search/category filters and recipe detail disclosures; branch cards, Open branch selector, and Retry branches.
- **Branch and service selection:** branch cards, Back to restaurants, Dine-in, Takeaway, Delivery, Loading, error, and Retry.
- **Menu and cart:** menu search, category, diet, price, and bar filters; Clear search and filters; item favourite, add/decrease/increase; cart remove/increase/decrease; subtotal/total; Place my order.
- **Reservation:** guest name, party size, date, time, table selection, Confirm reservation, Edit, Cancel, Save changes, Cancel editing, Dismiss, Order for my table, and manager-only Seat guest.
- **Orders and payments:** optional customer search/selection, Cash/Card/UPI, order item editing and quantity controls, payment recording/status, order preparation/ready/served/delivered/cancel actions, refund request/review, and list pagination.
- **Manager tools:** Revenue & Analytics, Manage Studio, Orders & Payments; studio tabs Outlets/Menu items/Categories/Customers; search, Add, Edit, Archive, Delete, Save, Cancel, Refresh, Retry, and Previous/Next; analytics outlet/date/range/metric selectors.
- **Earlier analytics app:** dashboard date-range/refresh controls, menu item search/category/editor, order search/status/channel/new-order controls, and CSV import file selection/preview.

The 13 form elements are the four auth forms (customer/manager sign-in, registration, forgot password, reset password), earlier login, manager demo code, recipe suggestion, order item edit, payment entry, two studio create/edit forms, earlier menu editor, and earlier order entry. Reservation entry and customer lookup are controlled fields rather than `<form>` elements. Recipe suggestion asks for customer name, city, recipe name, and phone.

## API routes

### Next.js handlers

| Method | Route |
| --- | --- |
| GET | `/api/analytics` |
| POST | `/api/auth/login`, `/api/auth/logout` |
| GET | `/api/auth/me` |
| GET, POST | `/api/categories` |
| GET, POST | `/api/menu-items` |
| GET, PATCH, DELETE | `/api/menu-items/[id]` |
| GET, POST | `/api/orders` |
| PATCH | `/api/orders/[id]` |
| GET | `/api/tables` |
| POST | `/api/v1/preview/imports` |

### Express API (`/api/v1`)

- **Health/docs:** `GET /health`, `GET /api/v1/health`, `GET /api-docs/openapi.json` (Swagger UI at `/api-docs`).
- **Auth:** `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`; `GET /auth/me`.
- **Restaurants:** `GET, POST /restaurants`; `GET, PATCH, DELETE /restaurants/:restaurantId`; `GET /restaurants/:restaurantId/menu` and `/restaurants/:restaurantId/tables`.
- **Menu/favourites:** `GET /menu/favourites-by-customers`, `/menu/specials`; `GET, POST /favourites`; `DELETE /favourites/:menuItemId`.
- **Tables/reservations:** `GET /tables/availability`; `GET, POST /reservations`; `PATCH, DELETE /reservations/:id`.
- **Orders/refunds:** `GET, POST /orders`; `GET /orders/me`, `/orders/queue`, `/orders/:id`, `/orders/:id/items`; `PATCH /orders/:id/items`, `/orders/:id/status`; `DELETE /orders/:id`; `POST /orders/:id/refund`; `GET /refunds`; `PATCH /refunds/:id`.
- **Payments:** `GET, POST /payments`; `PATCH /payments/:id/status`; `DELETE /payments/:id`.
- **Categories/customers:** `GET, POST /categories`; `PATCH, DELETE /categories/:id`; `GET, POST /customers`; `PATCH, DELETE /customers/:id`.
- **Studio admin:** `GET, POST /admin/menu-items`; `PATCH, DELETE /admin/menu-items/:id`; `PATCH /admin/menu-items/:id/stock`; `GET, POST /admin/tables`; `PATCH, DELETE /admin/tables/:id`.
- **Analytics:** `GET /analytics/dashboard`, `/summary`, `/revenue-by-item`, `/top-items`, `/refunds-by-item`, `/revenue-timeline`, `/stock`, `/studio`, `/rare-items`, `/sales-by-day`, `/popular-category`, `/revenue-breakdown`, `/top-customers`, and `/outlet-comparison`.
- **Other:** `GET /workspace`; `POST /events/token`; `GET /events/stream`; `GET, POST /recipe-suggestions`.

The routes are role-protected where needed; for example, customers receive 403 from `/admin/menu-items`.

## Database tables

Prisma defines 17 application tables: `User`, `RefreshToken`, `PasswordResetToken`, `Restaurant`, `Category`, `Customer`, `RecipeSuggestion`, `MenuItem`, `RestaurantTable`, `Reservation`, `Favourite`, `Order`, `OrderItem`, `Payment`, `Refund`, `RefundItem`, and `StockLog`. PostgreSQL also has Prisma's `_prisma_migrations` metadata table. Enums cover roles, order types/modes/subtypes/statuses, table and reservation status, refund status, payment method/status, and stock change type.

`MenuItem` stores a single price and flags/tags; `OrderItem` stores quantity and the server-side price snapshot. There are no item modifier/size/topping option models or option endpoints in this version.

## QA environment and results

Work was performed on branch `codex/restaurant-studio-e2e-qa`. A fresh PostgreSQL 17 cluster on localhost port 55432 and the `restaurant_studio_e2e` database were used. The existing PostgreSQL service on port 5432 and `.env` database URL were not used. The seed loaded four restaurants, nine categories, 200 menu items, and 600 sample orders/payments.

### Tested flows

| Flow | Result |
| --- | --- |
| Signup/login | Invalid registration input stayed on the form; duplicate email returned a clear conflict; wrong password showed a generic error; valid signup/login worked; password stored as bcrypt `$2b$10$`; logout returned to public entry. |
| Expiry/protected access | A separately configured QA API issued a 1-second access token: `/auth/me` returned 200 immediately and 401 after expiry. A customer was blocked from the manager page and received 403 for manager-only API access. |
| Menu | Harbor & Hearth showed 50 items across the seeded categories; search, empty results, bar/food filters, prices, and item images were present. All 50 visible item photos had distinct image URLs. |
| Options | Dine-in, Takeaway, and Delivery all selected the expected mode. Cash, Card, and UPI payment choices selected correctly; changing Cash to Card/UPI left the ₹150 cart total unchanged. The current model has no per-item modifiers or price-changing choices, so item-option pricing cannot be exercised without adding a feature. |
| Order/cart | Added a ₹150 dish, quantity changes recalculated ₹150/₹300 totals, and removing the final dish emptied the cart and disabled checkout. One UI order was saved as order #601 at ₹300 with one line of two items and a pending cash payment. A direct API request submitted a fake ₹0.01 unit price; the server saved the database price of ₹920 instead. That probe order (#602) was cancelled afterward. |
| Reservations | Created a 2-guest booking, edited guest/date/time/table, and cancelled it. The UI marked undersized tables unavailable. API tests rejected past time with 400 and a 2-seat table for 8 guests with 409. Two simultaneous users requesting the same table/slot produced one 201 and one 409. |
| Recipe suggestion | Saved one test suggestion through the UI with all four requested fields; the success state appeared and one row was present in the QA database. |
| Browser health | No browser console errors were recorded in customer or manager flows. |

### Reservation fix

The API previously advertised tables for past dates and accepted an 08:00 reservation. The current UI only exposed half-hour choices from 11:00 through 22:00, so the API and UI did not enforce the same rules. The API now rejects past slots, out-of-window times, and non-half-hour starts for availability, create, and edit operations. The booking form clears stale availability when the date/time/party changes, rejects past dates, and disables confirmation unless the selected table is in the latest availability response. No screens were redesigned and no features were added.

Changed files: `backend/src/services/reservations.service.ts`, `components/management/BookingSection.tsx`, `backend/test/domain.test.ts`, and `backend/test/integration.test.ts`.

### Verification

- `npm --prefix backend test` with the QA database and `RUN_DB_INTEGRATION_TESTS=true`: 7 passed, 0 failed, 0 skipped.
- `npm --prefix backend run build` with `VERCEL_ENV=preview` and the QA database: passed migrations, Prisma generation, seed guard, and TypeScript build.
- `npm run build` with the QA database: passed TypeScript/lint checks and generated all 27 page/API routes.
- Warm local API timing (15 calls per endpoint, first two omitted), p50/p95 in milliseconds: `/workspace` 57/248; menu 12/19; table availability 9/10; analytics 8/16. This is a local smoke benchmark, not a production load test.

### Scope limit

The user prompt ended after “6.”; flow 6 is not specified. The code and test coverage above are complete for the independent flows provided. The QA cluster was isolated from project/production data and is stopped.

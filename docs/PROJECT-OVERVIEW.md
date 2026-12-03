# Restaurant Order Analysis — Combined Project Overview

This document combines the product brief from the GitHub repository with the full-stack app
already present in the uploaded project. The uploaded app is the implementation base; the GitHub
repository supplies the broader feature goals.

## Source projects

- GitHub: [kushalreddy0507/Restaurant-order-analysis](https://github.com/kushalreddy0507/Restaurant-order-analysis)
- Uploaded project: Mise — Restaurant Orders & Menu Performance Analytics

The GitHub repository currently contains two README files (`README.MD` and `README.md`) and no
application source, database schema, SQL, or data files. Its README describes the intended product
and lists example technologies as placeholders. The uploaded project contains the working app
structure and its PostgreSQL/Prisma implementation.

## Combined product

A restaurant analytics and operations web app for tracking sales and orders, understanding menu
performance and busy periods, and managing the menu and order workflow. The GitHub brief also
identifies customer trends and data import as product goals.

## What the uploaded app already provides

- **Frontend:** Next.js App Router dashboard with dashboard, orders, menu, and insights views.
- **Backend:** Next.js REST endpoints for authentication, analytics, orders, menu items, categories,
  and tables. Request data is validated, and protected endpoints check the user's session.
- **Database:** PostgreSQL through Prisma, with users, categories, menu items, restaurant tables,
  orders, and order line items. Sale-time price and cost snapshots preserve historical totals.
- **Authentication:** bcrypt password hashes, signed JWT sessions in an httpOnly cookie, protected
  routes, and `ADMIN`, `MANAGER`, and `STAFF` roles. Menu changes are limited to admins and managers.
- **Analytics:** Revenue, order counts, average order value, category and order-type breakdowns,
  top and low-revenue items, menu profitability/popularity, and busy-hour analysis.
- **Operations:** Create and update orders, manage menu items and categories, and retire menu items
  that already appear in sales history.
- **Starter preview:** A public sample dashboard is available at `/preview`. The import screen can
  inspect a CSV, show a few rows, and map headers for review. This preview does not save orders.

## GitHub brief compared with the uploaded app

| Goal in the GitHub brief | Current state in the uploaded app |
| --- | --- |
| Sales and revenue over selectable periods | Available through the analytics dashboard and API |
| Best- and least-performing menu items | Available by revenue; item popularity is also included in menu insights |
| Peak hours and busy periods | Available in the analytics dashboard |
| Average order value and sales trends | Available in the analytics dashboard |
| Interactive charts and dashboards | Available in the dashboard and insights views |
| Customer trends | Limited: an order can have an optional customer name, but there is no customer profile or repeat-customer model |
| CSV/Excel import | CSV preview and header mapping are present; Excel parsing and database persistence remain future work |
| Sales forecasting | Not present |
| Inventory insights | Not present |
| Multiple restaurant locations | Not present; the current data model serves one restaurant |

Excel parsing, persistent imports, forecasting, inventory, and multi-restaurant support remain
future work. The GitHub README contains goals only; it supplied no source code for those features.

## Working baseline

Use the uploaded Next.js app as the codebase for upcoming interface, backend, and authentication
work. Keep the GitHub README's sales-analysis goals as product context. The two README variants are
consolidated here so the project has one clear description and a concrete record of what exists
today versus what remains a future feature.

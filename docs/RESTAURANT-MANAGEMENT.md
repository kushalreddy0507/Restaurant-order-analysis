# Restaurant Management demo

The `/management` experience is a self-contained restaurant ordering and analytics demo inside the existing Next.js application. It uses generated sample data and saves changes in the current browser with `localStorage`; no database, account, or external service is required for this demo.

## Run it

From the repository root:

```bash
npm install
npm run dev
```

Open [http://localhost:3000/management](http://localhost:3000/management). The root page redirects to this experience. Choose a restaurant and service mode to begin. The admin dashboard can download the generated menu dataset as CSV. Use **Reset demo data** to restore the original sample orders, bookings, and inventory.

The existing PostgreSQL/Prisma-backed analytics application remains available in its existing routes. This management demo does not write to that database.

## Included sample dataset

`lib/management/sample-data.json` stores four restaurants and 104 restaurant-menu rows: 24 shared food and non-alcoholic items per restaurant, plus four alcoholic items only for restaurants with a bar. `lib/management/sample-data.ts` loads that local JSON fixture and creates example orders, refunds, and reservations so the dashboard has meaningful charts on first run.

The downloadable CSV includes restaurant and item identifiers, restaurant name, bar availability, item name, category, sale price, cost price, stock quantity, tags, and diet/bar flags. Tags include `Customer Favourite` and `Restaurant Special`.

## Data model

The client state is a JSON object stored under `mise-restaurant-management-v1` in the browser. Its normalized conceptual entities are:

| Entity | Important fields | Relationship |
| --- | --- | --- |
| Restaurant | `id`, `name`, `city`, `hasBar` | One restaurant has many menu items, tables, orders, and reservations. |
| MenuItem | `id`, `restaurantId`, `name`, `category`, `price`, `costPrice`, `stockQuantity`, `openingStock`, `tags`, `isVeg`, `isBar` | Belongs to a restaurant; bar items are hidden when `hasBar` is false. |
| RestaurantTable | `id`, `restaurantId`, `label`, `capacity` | A restaurant has multiple tables. Table definitions are seeded in `lib/management/model.ts`. |
| Reservation | `id`, `restaurantId`, `guestName`, `partySize`, `date`, `time`, `tableId`, `status` | Belongs to a restaurant and table; bookings for the same table cannot overlap the 90-minute seating window. |
| Order | `id`, `orderNumber`, `restaurantId`, `type`, `status`, `createdAt`, `tableId`, `reservationId` | Belongs to a restaurant; dine-in orders can reference a reservation. |
| OrderLine | `id`, `menuItemId`, `name`, `quantity`, `refundedQuantity`, `unitPrice`, `unitCost` | Belongs to an order and snapshots the item's sale/cost prices at checkout. |
| Favourite | Menu item IDs in `favourites` | Browser-local list of saved items. |

For a persistent production database, these entities map naturally to relational tables with foreign keys from menu items, tables, reservations, and orders to restaurants; order lines to orders and menu items; and reservations to tables. Add a user/restaurant membership relation before enabling real multi-user access.

## Demo business rules

- An order is checked against available stock and inventory is reduced when the order is placed.
- Cancelling an eligible order restores its unrefunded units. Refunding a unit restores one unit and reduces net revenue.
- Sold-out menu items cannot be added to a cart.
- Reservation availability checks party capacity and overlapping 90-minute reservations.
- Active online orders use FIFO advancement; a later order cannot advance before the oldest active online order.
- Admin metrics exclude cancelled orders. Net revenue equals gross revenue minus refunded amounts.
- Low stock is 8 units or fewer. Cost used is based on net units sold and the order-line cost snapshot.

## Main source areas

- `app/management/` contains the route and responsive page styling.
- `components/management/` contains the restaurant picker, ordering screens, reservations, order history, and dashboard.
- `lib/management/` contains the local JSON fixture, state types, reservation availability, and analytics calculations.

## Current persistence boundary

Browser storage is local to one browser profile and is not shared between users or devices. Clearing site data clears this demo. Authentication, database persistence, production payment/refund processing, CSV import, and Excel import are not connected in this version; the existing application backend remains separate.

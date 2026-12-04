-- Restaurant Studio analytics reference (PostgreSQL).
-- All values are bound parameters. Never concatenate query-string values into SQL.
-- $1 = restaurant UUID (NULL means Restaurant Studio / all outlets)
-- $2 = inclusive start timestamp; $3 = exclusive end timestamp
-- $4 = local UTC offset in minutes (330 for India Standard Time)
-- Order counts include non-cancelled orders. Revenue, menu sales, and customer spend
-- include only orders whose PAID payments cover the full recorded order total.

-- Reusable scope helper for this reference file. The API uses the equivalent parameterized CTE.
CREATE OR REPLACE FUNCTION studio_order_scope(
  p_restaurant_id uuid,
  p_from timestamp,
  p_to_exclusive timestamp,
  p_utc_offset_minutes integer
)
RETURNS TABLE (
  order_id uuid,
  restaurant_id uuid,
  customer_id uuid,
  order_date timestamp,
  total_amount numeric,
  local_created_at timestamp,
  paid_amount numeric
)
LANGUAGE SQL STABLE AS $$
  WITH scoped_orders AS (
    SELECT o."id", o."restaurantId", o."customerId", o."createdAt", o."totalAmount",
      SUM(p."amount") FILTER (WHERE p."status" = 'PAID'::"PaymentStatus") AS paid_sum
    FROM "Order" o
    LEFT JOIN "Payment" p ON p."orderId" = o."id"
    WHERE o."status" <> 'CANCELLED'::"OrderStatus"
      AND o."createdAt" >= p_from AND o."createdAt" < p_to_exclusive
      AND (p_restaurant_id IS NULL OR o."restaurantId" = p_restaurant_id)
    GROUP BY o."id", o."restaurantId", o."customerId", o."createdAt", o."totalAmount"
  )
  SELECT s."id", s."restaurantId", s."customerId", s."createdAt", s."totalAmount",
    s."createdAt" + (p_utc_offset_minutes * INTERVAL '1 minute'),
    CASE WHEN s.paid_sum >= s."totalAmount" THEN s.paid_sum ELSE NULL END
  FROM scoped_orders s;
$$;

-- 1. KPI summary: all non-cancelled orders, paid revenue, paid order count, paid AOV.
SELECT COALESCE(SUM(s.paid_amount), 0) AS total_revenue,
       COUNT(*) AS total_orders,
       COUNT(*) FILTER (WHERE s.paid_amount IS NOT NULL) AS paid_order_count,
       COALESCE(SUM(s.paid_amount) / NULLIF(COUNT(*) FILTER (WHERE s.paid_amount IS NOT NULL), 0), 0) AS average_order_value
FROM studio_order_scope($1, $2, $3, $4) s;

-- Shared item-sales shape. For a scoped outlet, use the same item ranking query with $1 set.
-- 2. Best-selling menu item by total quantity sold.
SELECT mi."id" AS item_id, mi."name", c."name" AS category, r."name" AS outlet,
       SUM(oi."quantity") AS quantity_sold,
       SUM(oi."quantity" * oi."unitPrice") AS revenue
FROM studio_order_scope($1, $2, $3, $4) s
JOIN "OrderItem" oi ON oi."orderId" = s.order_id
JOIN "MenuItem" mi ON mi."id" = oi."menuItemId"
JOIN "Category" c ON c."id" = mi."categoryId"
JOIN "Restaurant" r ON r."id" = s.restaurant_id
WHERE s.paid_amount IS NOT NULL
GROUP BY mi."id", mi."name", c."name", r."name"
ORDER BY quantity_sold DESC, mi."name" ASC
LIMIT 10;

-- 3. Highest-revenue menu items (including unit quantity for context).
SELECT mi."id" AS item_id, mi."name", c."name" AS category, r."name" AS outlet,
       SUM(oi."quantity") AS quantity_sold,
       SUM(oi."quantity" * oi."unitPrice") AS revenue
FROM studio_order_scope($1, $2, $3, $4) s
JOIN "OrderItem" oi ON oi."orderId" = s.order_id
JOIN "MenuItem" mi ON mi."id" = oi."menuItemId"
JOIN "Category" c ON c."id" = mi."categoryId"
JOIN "Restaurant" r ON r."id" = s.restaurant_id
WHERE s.paid_amount IS NOT NULL
GROUP BY mi."id", mi."name", c."name", r."name"
ORDER BY revenue DESC, mi."name" ASC
LIMIT 100;

-- 4. Rarely ordered menu items. LEFT JOIN and FILTER retain zero-sale rows.
SELECT mi."id" AS item_id, mi."name", c."name" AS category, r."name" AS outlet,
       COALESCE(SUM(oi."quantity") FILTER (WHERE s.paid_amount IS NOT NULL), 0) AS quantity_sold,
       COALESCE(SUM(oi."quantity" * oi."unitPrice") FILTER (WHERE s.paid_amount IS NOT NULL), 0) AS revenue
FROM "MenuItem" mi
JOIN "Restaurant" r ON r."id" = mi."restaurantId"
JOIN "Category" c ON c."id" = mi."categoryId"
LEFT JOIN "OrderItem" oi ON oi."menuItemId" = mi."id"
LEFT JOIN studio_order_scope($1, $2, $3, $4) s ON s.order_id = oi."orderId"
WHERE ($1 IS NULL OR mi."restaurantId" = $1)
GROUP BY mi."id", mi."name", c."name", r."name"
ORDER BY quantity_sold ASC, revenue ASC, mi."name" ASC
LIMIT 10;

-- 5. Sales by calendar date. Dates are converted to the configured local offset first.
SELECT TO_CHAR(DATE_TRUNC('day', s.local_created_at), 'YYYY-MM-DD') AS sales_date,
       SUM(s.paid_amount) AS revenue,
       COUNT(*) AS paid_order_count
FROM studio_order_scope($1, $2, $3, $4) s
WHERE s.paid_amount IS NOT NULL
GROUP BY DATE_TRUNC('day', s.local_created_at)
ORDER BY DATE_TRUNC('day', s.local_created_at);

-- 6. Sales by weekday (ISO weekday: Monday = 1, Sunday = 7).
SELECT EXTRACT(ISODOW FROM s.local_created_at)::integer AS weekday,
       TO_CHAR(s.local_created_at, 'FMDay') AS weekday_name,
       SUM(s.paid_amount) AS revenue,
       COUNT(*) AS paid_order_count
FROM studio_order_scope($1, $2, $3, $4) s
WHERE s.paid_amount IS NOT NULL
GROUP BY EXTRACT(ISODOW FROM s.local_created_at), TO_CHAR(s.local_created_at, 'FMDay')
ORDER BY weekday;

-- 7. Popular categories by quantity sold and menu-item revenue.
SELECT c."name" AS category,
       SUM(oi."quantity") AS quantity_sold,
       SUM(oi."quantity" * oi."unitPrice") AS revenue
FROM studio_order_scope($1, $2, $3, $4) s
JOIN "OrderItem" oi ON oi."orderId" = s.order_id
JOIN "MenuItem" mi ON mi."id" = oi."menuItemId"
JOIN "Category" c ON c."id" = mi."categoryId"
WHERE s.paid_amount IS NOT NULL
GROUP BY c."name"
ORDER BY quantity_sold DESC, revenue DESC;

-- 8a. Daily paid revenue and paid order count (see query 5).
-- 8b. Monthly paid revenue, paid order count, and average paid order value.
SELECT TO_CHAR(DATE_TRUNC('month', s.local_created_at), 'YYYY-MM') AS sales_month,
       SUM(s.paid_amount) AS revenue,
       COUNT(*) AS paid_order_count,
       AVG(s.paid_amount) AS average_order_value
FROM studio_order_scope($1, $2, $3, $4) s
WHERE s.paid_amount IS NOT NULL
GROUP BY DATE_TRUNC('month', s.local_created_at)
ORDER BY DATE_TRUNC('month', s.local_created_at);

-- 9. Top customers: order count includes non-cancelled orders; total spend is paid-only.
SELECT c."id" AS customer_id, c."name", c."phone", c."email",
       COUNT(*) AS order_count,
       COALESCE(SUM(s.paid_amount), 0) AS total_spend
FROM studio_order_scope($1, $2, $3, $4) s
JOIN "Customer" c ON c."id" = s.customer_id
GROUP BY c."id", c."name", c."phone", c."email"
ORDER BY order_count DESC, total_spend DESC, c."name" ASC
LIMIT 10;

-- 10. Four-outlet comparison. Pass NULL for $1 so all outlets stay visible in either UI mode.
WITH scoped_orders AS (
  SELECT * FROM studio_order_scope(NULL, $2, $3, $4)
), outlet_totals AS (
  SELECT s.restaurant_id,
    COUNT(*) AS order_count,
    COALESCE(SUM(s.paid_amount), 0) AS revenue
  FROM scoped_orders s
  GROUP BY s.restaurant_id
), totals AS (
  SELECT COALESCE(SUM(revenue), 0) AS revenue,
         COALESCE(SUM(order_count), 0) AS order_count
  FROM outlet_totals
)
SELECT r."id" AS restaurant_id, r."slug", r."name" AS restaurant,
       COALESCE(o.order_count, 0) AS order_count,
       COALESCE(o.revenue, 0) AS revenue,
       CASE WHEN t.revenue = 0 THEN 0 ELSE ROUND(COALESCE(o.revenue, 0) * 100 / t.revenue, 2) END AS revenue_share_percent,
       CASE WHEN t.order_count = 0 THEN 0 ELSE ROUND(COALESCE(o.order_count, 0) * 100.0 / t.order_count, 2) END AS order_share_percent
FROM "Restaurant" r
LEFT JOIN outlet_totals o ON o.restaurant_id = r."id"
CROSS JOIN totals t
ORDER BY r."name";

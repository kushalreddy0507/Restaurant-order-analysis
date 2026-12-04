-- Expand the existing Restaurant Studio schema with normalized customers and payments.
-- Backfill the legacy nullable outlet/customer fields before enforcing the new constraints.

CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'UPI');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

ALTER TABLE "Restaurant"
  ADD COLUMN "location" TEXT,
  ADD COLUMN "phone" TEXT;

CREATE TABLE "Customer" (
  "id" UUID NOT NULL,
  "userId" UUID,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "email" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Customer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Customer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Customer_userId_key" ON "Customer"("userId");
CREATE UNIQUE INDEX "Customer_phone_key" ON "Customer"("phone");
CREATE UNIQUE INDEX "Customer_email_key" ON "Customer"("email");
CREATE INDEX "Customer_name_idx" ON "Customer"("name");
CREATE INDEX "Customer_createdAt_idx" ON "Customer"("createdAt");

ALTER TABLE "Order"
  ADD COLUMN "customerId" UUID,
  ADD COLUMN "totalAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "seedKey" TEXT;

-- A legacy database may have orders and catalog rows from before outlets were introduced.
-- Seed the four canonical outlets with stable ids, then attach legacy rows to the first outlet.
INSERT INTO "Restaurant" ("id", "slug", "name", "city", "location", "phone", "hasBar", "description", "mark", "tone", "createdAt")
VALUES
  ('00000000-0000-4000-8000-000000000001', 'R01', 'Harbor & Hearth', 'Bengaluru', 'Indiranagar, Bengaluru', '+91-8040010001', TRUE, 'Wood-fired plates and a welcoming bar.', 'HH', 'sage', CURRENT_TIMESTAMP),
  ('00000000-0000-4000-8000-000000000002', 'R02', 'Saffron Lane', 'Mysuru', 'Kuvempunagar, Mysuru', '+91-8214010002', FALSE, 'South Indian comfort with a modern touch.', 'SL', 'saffron', CURRENT_TIMESTAMP),
  ('00000000-0000-4000-8000-000000000003', 'R03', 'Garden Spoon', 'Bengaluru', 'Jayanagar, Bengaluru', '+91-8040010003', FALSE, 'Seasonal bowls and fresh greens.', 'GS', 'garden', CURRENT_TIMESTAMP),
  ('00000000-0000-4000-8000-000000000004', 'R04', 'Copper Plate Social', 'Hyderabad', 'Jubilee Hills, Hyderabad', '+91-4040010004', TRUE, 'A lively kitchen for sharing plates.', 'CP', 'copper', CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

ALTER TABLE "MenuItem" ALTER COLUMN "updatedAt" DROP DEFAULT;

UPDATE "MenuItem"
SET "restaurantId" = (SELECT "id" FROM "Restaurant" WHERE "slug" = 'R01')
WHERE "restaurantId" IS NULL;

UPDATE "Order"
SET "restaurantId" = (SELECT "id" FROM "Restaurant" WHERE "slug" = 'R01')
WHERE "restaurantId" IS NULL;

-- Preserve registered customers and link their historic orders.
INSERT INTO "Customer" ("id", "userId", "name", "email", "createdAt")
SELECT gen_random_uuid(), u."id", u."name", u."email", u."createdAt"
FROM "User" AS u
WHERE EXISTS (SELECT 1 FROM "Order" AS o WHERE o."userId" = u."id")
ON CONFLICT ("userId") DO NOTHING;

UPDATE "Order" AS o
SET "customerId" = c."id"
FROM "Customer" AS c
WHERE o."customerId" IS NULL AND o."userId" = c."userId";

-- Give guest/legacy orders stable customer rows without losing their display names.
INSERT INTO "Customer" ("id", "name", "createdAt")
SELECT md5(o."id"::TEXT)::UUID,
       COALESCE(NULLIF(BTRIM(o."customerName"), ''), 'Guest #' || o."orderNumber"::TEXT),
       o."createdAt"
FROM "Order" AS o
WHERE o."customerId" IS NULL;

UPDATE "Order" AS o
SET "customerId" = md5(o."id"::TEXT)::UUID
WHERE o."customerId" IS NULL;

UPDATE "Order" AS o
SET "totalAmount" = COALESCE((
  SELECT SUM(oi."quantity" * oi."unitPrice")
  FROM "OrderItem" AS oi
  WHERE oi."orderId" = o."id"
), 0);

ALTER TABLE "Order"
  ALTER COLUMN "restaurantId" SET NOT NULL,
  ALTER COLUMN "customerId" SET NOT NULL;

ALTER TABLE "Order" DROP CONSTRAINT "Order_restaurantId_fkey";
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_restaurantId_fkey"
  FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Order_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Order_totalAmount_check" CHECK ("totalAmount" >= 0);

ALTER TABLE "MenuItem" ALTER COLUMN "restaurantId" SET NOT NULL;

CREATE UNIQUE INDEX "Order_seedKey_key" ON "Order"("seedKey");
CREATE INDEX "Order_restaurantId_status_createdAt_idx" ON "Order"("restaurantId", "status", "createdAt");

CREATE TABLE "Payment" (
  "id" UUID NOT NULL,
  "orderId" UUID NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "method" "PaymentMethod" NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Payment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Payment_amount_check" CHECK ("amount" >= 0)
);

CREATE INDEX "Payment_orderId_status_idx" ON "Payment"("orderId", "status");
CREATE INDEX "Payment_paymentDate_status_idx" ON "Payment"("paymentDate", "status");

-- Previously completed orders were recorded as sales; retain them as paid during migration.
INSERT INTO "Payment" ("id", "orderId", "amount", "method", "status", "paymentDate", "createdAt")
SELECT gen_random_uuid(), o."id", o."totalAmount", 'CARD'::"PaymentMethod", 'PAID'::"PaymentStatus", COALESCE(o."completedAt", o."createdAt"), o."createdAt"
FROM "Order" AS o
WHERE o."status" IN ('SERVED'::"OrderStatus", 'DELIVERED'::"OrderStatus", 'COMPLETED'::"OrderStatus")
  AND o."totalAmount" > 0;

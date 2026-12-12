-- Allow re-booking a table slot once an earlier reservation is cancelled, completed, or marked no-show,
-- and add composite indexes for fast queue position and reservation conflict checks.
DROP INDEX IF EXISTS "Reservation_tableId_startAt_key";

CREATE UNIQUE INDEX IF NOT EXISTS "Reservation_active_table_start_key"
  ON "Reservation"("tableId", "startAt")
  WHERE "status" IN ('RESERVED'::"ReservationStatus", 'OCCUPIED'::"ReservationStatus");

CREATE INDEX IF NOT EXISTS "Reservation_tableId_status_startAt_endAt_idx"
  ON "Reservation"("tableId", "status", "startAt", "endAt");

CREATE INDEX IF NOT EXISTS "Order_restaurantId_mode_status_createdAt_orderNumber_idx"
  ON "Order"("restaurantId", "mode", "status", "createdAt", "orderNumber");

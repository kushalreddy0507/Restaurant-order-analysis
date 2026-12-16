import assert from "node:assert/strict";
import test from "node:test";
import { canDeductStock, overlaps } from "../src/lib/domain";
import { parseRestaurantLocalTime, validateReservationSlot } from "../src/services/reservations.service";

test("reservation overlaps include shared minutes and reject touching slots", () => {
  assert.equal(overlaps(100, 190, 189, 240), true);
  assert.equal(overlaps(100, 190, 190, 280), false);
  assert.equal(overlaps(100, 190, 50, 100), false);
});

test("restaurant local time converts to UTC using the configured offset", () => {
  process.env.RESTAURANT_UTC_OFFSET = "+05:30";
  assert.equal(parseRestaurantLocalTime("2026-12-03", "19:00").toISOString(), "2026-12-03T13:30:00.000Z");
  assert.throws(() => parseRestaurantLocalTime("2026-02-31", "19:00"), { status: 400 });
});

test("reservation slots must be future, within service hours, and on a half-hour", () => {
  assert.equal(validateReservationSlot("2099-01-01", "11:00").toISOString(), "2099-01-01T05:30:00.000Z");
  assert.equal(validateReservationSlot("2099-01-01", "22:00").toISOString(), "2099-01-01T16:30:00.000Z");
  for (const [date, time, code] of [
    ["2099-01-01", "08:00", "BOOKING_OUTSIDE_HOURS"],
    ["2099-01-01", "22:30", "BOOKING_OUTSIDE_HOURS"],
    ["2099-01-01", "19:15", "BOOKING_OUTSIDE_HOURS"],
    ["2000-01-01", "19:00", "BOOKING_IN_PAST"],
  ]) {
    assert.throws(() => validateReservationSlot(date, time), (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === code);
  }
});

test("stock deduction accepts only positive quantities within available stock", () => {
  assert.equal(canDeductStock(4, 4), true);
  assert.equal(canDeductStock(3, 4), false);
  assert.equal(canDeductStock(4, 0), false);
  assert.equal(canDeductStock(4, 1.5), false);
});

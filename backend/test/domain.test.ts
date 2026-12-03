import assert from "node:assert/strict";
import test from "node:test";
import { canDeductStock, overlaps } from "../src/lib/domain";
import { parseRestaurantLocalTime } from "../src/services/reservations.service";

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

test("stock deduction accepts only positive quantities within available stock", () => {
  assert.equal(canDeductStock(4, 4), true);
  assert.equal(canDeductStock(3, 4), false);
  assert.equal(canDeductStock(4, 0), false);
  assert.equal(canDeductStock(4, 1.5), false);
});

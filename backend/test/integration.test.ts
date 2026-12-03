import assert from "node:assert/strict";
import test from "node:test";
import { OrderMode, OrderSubType, Role } from "@prisma/client";

const enabled = process.env.RUN_DB_INTEGRATION_TESTS === "true" && Boolean(process.env.TEST_DATABASE_URL);

test("PostgreSQL auth, reservation conflict, and stock deduction flows", { skip: !enabled }, async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL!;
  process.env.JWT_ACCESS_SECRET ||= "integration-test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET ||= "integration-test-refresh-secret-at-least-32-characters";

  const [{ prisma }, { registerUser }, { createReservation }, { createOrder }] = await Promise.all([
    import("../src/lib/prisma"),
    import("../src/services/auth.service"),
    import("../src/services/reservations.service"),
    import("../src/services/orders.service"),
  ]);
  const suffix = Date.now() + "-" + Math.random().toString(36).slice(2, 9);
  const slug = "integration-" + suffix;
  const customerEmail = "customer-" + suffix + "@example.test";
  const secondEmail = "second-" + suffix + "@example.test";
  const categoryName = "Integration " + suffix;
  let restaurantId = "";
  const userIds: string[] = [];

  try {
    const customer = await registerUser({ name: "Integration Customer", email: customerEmail, password: "TestPassword123!" });
    userIds.push(customer.user.id);
    const secondCustomer = await registerUser({ name: "Second Customer", email: secondEmail, password: "TestPassword123!" });
    userIds.push(secondCustomer.user.id);
    assert.equal(customer.user.role, "CUSTOMER");

    const restaurant = await prisma.restaurant.create({ data: { slug, name: "Integration Restaurant", city: "Test City" } });
    restaurantId = restaurant.id;
    const category = await prisma.category.create({ data: { name: categoryName } });
    const item = await prisma.menuItem.create({
      data: {
        restaurantId,
        categoryId: category.id,
        name: "Stock Test Dish",
        price: 10,
        cost: 4,
        stockQuantity: 5,
        openingStock: 5,
      },
    });
    const table = await prisma.restaurantTable.create({ data: { restaurantId, label: "TEST-" + suffix, capacity: 4 } });

    const offsetMatch = /^([+-])([0-9]{2}):([0-9]{2})$/.exec(process.env.RESTAURANT_UTC_OFFSET ?? "+05:30");
    const offset = offsetMatch ? (offsetMatch[1] === "-" ? -1 : 1) * (Number(offsetMatch[2]) * 60 + Number(offsetMatch[3])) : 330;
    const local = new Date(Date.now() + 3 * 60 * 60_000 + offset * 60_000);
    const date = local.toISOString().slice(0, 10);
    const time = local.toISOString().slice(11, 16);
    const overlapLocal = new Date(local.getTime() + 30 * 60_000);
    const overlappingDate = overlapLocal.toISOString().slice(0, 10);
    const overlappingTime = overlapLocal.toISOString().slice(11, 16);
    const firstReservation = await createReservation(
      { userId: customer.user.id, role: Role.CUSTOMER, name: customer.user.name },
      { restaurantId: slug, tableId: table.id, partySize: 2, date, time },
    );
    await assert.rejects(
      createReservation(
        { userId: secondCustomer.user.id, role: Role.CUSTOMER, name: secondCustomer.user.name },
        { restaurantId: slug, tableId: table.id, partySize: 3, date: overlappingDate, time: overlappingTime },
      ),
      (error: unknown) => typeof error === "object" && error !== null && "status" in error && error.status === 409,
    );
    assert.equal(firstReservation.tableId, table.id);

    const orderActor = { userId: customer.user.id, role: Role.CUSTOMER, name: customer.user.name };
    await createOrder(orderActor, { restaurantId: slug, mode: OrderMode.ONLINE, subtype: OrderSubType.TAKEAWAY, items: [{ menuItemId: item.id, quantity: 2 }] });
    assert.equal((await prisma.menuItem.findUniqueOrThrow({ where: { id: item.id } })).stockQuantity, 3);
    await assert.rejects(
      createOrder(orderActor, { restaurantId: slug, mode: OrderMode.ONLINE, subtype: OrderSubType.TAKEAWAY, items: [{ menuItemId: item.id, quantity: 4 }] }),
      (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "OUT_OF_STOCK",
    );
    assert.equal((await prisma.menuItem.findUniqueOrThrow({ where: { id: item.id } })).stockQuantity, 3);
  } finally {
    if (restaurantId) {
      await prisma.reservation.deleteMany({ where: { restaurantId } });
      await prisma.stockLog.deleteMany({ where: { menuItem: { restaurantId } } });
      await prisma.order.deleteMany({ where: { restaurantId } });
      await prisma.favourite.deleteMany({ where: { restaurantId } });
      await prisma.menuItem.deleteMany({ where: { restaurantId } });
      await prisma.restaurantTable.deleteMany({ where: { restaurantId } });
      await prisma.restaurant.delete({ where: { id: restaurantId } });
      await prisma.category.deleteMany({ where: { name: categoryName } });
    }
    if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});

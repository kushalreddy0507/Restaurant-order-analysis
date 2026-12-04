const { execFileSync } = require("node:child_process");
const { resolve } = require("node:path");
const { PrismaClient } = require("@prisma/client");

async function main() {
  if (process.env.VERCEL_ENV !== "production") {
    console.info("Skipping production database migrations outside the Vercel production build.");
    return;
  }

  const prisma = new PrismaClient();
  const backendRoot = resolve(__dirname, "..");
  const schemaPath = "../prisma/schema.prisma";
  const cli = require.resolve("prisma");
  const runPrisma = (args) => execFileSync(process.execPath, [cli, ...args], { cwd: backendRoot, stdio: "inherit" });

  try {
    const [state] = await prisma.$queryRawUnsafe(`
      SELECT
        to_regclass('public."_prisma_migrations"') IS NOT NULL AS "hasMigrations",
        to_regclass('public."User"') IS NOT NULL AS "hasUsers",
        to_regclass('public."Restaurant"') IS NOT NULL AS "hasRestaurants",
        to_regclass('public."Category"') IS NOT NULL AS "hasCategories",
        to_regclass('public."MenuItem"') IS NOT NULL AS "hasMenuItems",
        to_regclass('public."Order"') IS NOT NULL AS "hasOrders",
        to_regclass('public."OrderItem"') IS NOT NULL AS "hasOrderItems"
    `);
    const hasApplicationSchema = [state.hasUsers, state.hasRestaurants, state.hasCategories, state.hasMenuItems, state.hasOrders, state.hasOrderItems].every(Boolean);
    let migrationCount = 0;
    if (state.hasMigrations) {
      const [row] = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS "count" FROM "_prisma_migrations"`);
      migrationCount = row.count;
    }

    if (!state.hasMigrations && hasApplicationSchema || state.hasMigrations && migrationCount === 0 && hasApplicationSchema) {
      console.info("Existing Restaurant Studio schema found; baselining the three already-installed migrations.");
      for (const migration of ["202612030000_initial", "202612030001_ordering_roles", "202612030002_ordering_models"]) {
        runPrisma(["migrate", "resolve", "--applied", migration, "--schema", schemaPath]);
      }
    } else if (!state.hasMigrations && !hasApplicationSchema && [state.hasUsers, state.hasRestaurants, state.hasCategories, state.hasMenuItems, state.hasOrders, state.hasOrderItems].some(Boolean)) {
      throw new Error("The production database has a partial application schema; refusing to baseline it automatically.");
    }

    runPrisma(["migrate", "deploy", "--schema", schemaPath]);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Production database migration failed.", error);
  process.exitCode = 1;
});

import "dotenv/config";
import { app } from "./app";
import { prisma } from "./lib/prisma";
import { releaseNoShows } from "./services/reservations.service";

const port = Number(process.env.PORT || 4100);
const noShowTimer = setInterval(() => {
  void releaseNoShows().catch((error) => console.error("Could not expire reservation no-shows.", error));
}, 60_000);
noShowTimer.unref();
void releaseNoShows().catch((error) => console.error("Could not expire reservation no-shows.", error));
const server = app.listen(port, () => console.info(`Restaurant API listening on http://localhost:${port}`));

async function shutdown(signal: string) {
  clearInterval(noShowTimer);
  console.info(`${signal} received; closing API server.`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

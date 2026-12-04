const { execFileSync } = require("node:child_process");
const { resolve } = require("node:path");

if (process.env.VERCEL_ENV !== "production") {
  console.info("Skipping production Restaurant Studio seed outside the Vercel production build.");
  process.exit(0);
}

execFileSync("npm", ["run", "db:seed"], {
  cwd: resolve(__dirname, ".."),
  stdio: "inherit",
});

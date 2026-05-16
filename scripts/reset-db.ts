/**
 * Reset the local SQLite database by deleting and re-creating it.
 * Run with: bun run scripts/reset-db.ts
 */
import { unlinkSync } from "node:fs";
import { execSync } from "node:child_process";

const DB_PATH = ".data/summit.db";

try {
  unlinkSync(DB_PATH);
  console.log(`Deleted ${DB_PATH}`);
} catch {
  console.log(`${DB_PATH} does not exist, skipping.`);
}

console.log("Running migrations...");
execSync("bun run db:migrate", { stdio: "inherit" });

console.log("Database reset complete.");

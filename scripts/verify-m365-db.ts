import { existsSync } from "node:fs";
import { join } from "node:path";

const migrationPath = join(
  process.cwd(),
  "supabase",
  "migrations",
  "20261205_m365_integration.sql",
);
if (!existsSync(migrationPath)) {
  console.error("Missing migration file:", migrationPath);
  process.exit(1);
}
console.log("OK: migration file present at", migrationPath);

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = resolve(rootDir, "migrations");
const migratorPath = resolve(rootDir, "worker", "d1-migrator.ts");
const publicSrc = resolve(rootDir, "frontend", "dist", "public");
const adminSrc = resolve(rootDir, "frontend", "dist", "admin");
const outDir = resolve(rootDir, "dist");
const outAdminDir = resolve(outDir, "admin");

const migrationFiles = readdirSync(migrationsDir, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".sql"))
  .map((entry) => entry.name)
  .sort();
const migratorSrc = readFileSync(migratorPath, "utf8");
const missingMigrations = migrationFiles.filter(
  (name) => !migratorSrc.includes(JSON.stringify(name)),
);
if (missingMigrations.length > 0) {
  console.error(
    `[cf-dist] Missing migration(s) in worker/d1-migrator.ts: ${missingMigrations.join(", ")}`,
  );
  process.exit(1);
}

if (!existsSync(resolve(publicSrc, "index.html"))) {
  console.error("Missing frontend/dist/public/index.html. Run `npm run build -w frontend` first.");
  process.exit(1);
}
if (!existsSync(resolve(adminSrc, "index.html"))) {
  console.error("Missing frontend/dist/admin/index.html. Run `npm run build -w frontend` first.");
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
cpSync(publicSrc, outDir, { recursive: true });
mkdirSync(outAdminDir, { recursive: true });
cpSync(adminSrc, outAdminDir, { recursive: true });

console.log("[cf-dist] Assembled Cloudflare static assets into dist/");


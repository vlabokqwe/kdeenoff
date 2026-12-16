import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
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

// Ref Chat sticker packs: the Worker has no node_modules at runtime, so the pack images and the
// file lists the sticker catalog is built from ship as static assets under dist/chat-packs/.
const backendRequire = createRequire(resolve(rootDir, "backend", "package.json"));
const blobcatDir = dirname(backendRequire.resolve("blobcat/package.json"));
const fluentDir = join(dirname(backendRequire.resolve("@lobehub/fluent-emoji-3d/package.json")), "assets");
const emojilibAll = JSON.parse(readFileSync(backendRequire.resolve("@lobehub/emojilib/index.json"), "utf8"));

const blobcatFiles = readdirSync(blobcatDir).filter((f) => /^[A-Za-z0-9_.-]+\.png$/i.test(f));
const fluentFiles = readdirSync(fluentDir).filter((f) => /^[0-9a-f-]+\.webp$/i.test(f));
const fluentSet = new Set(fluentFiles);
const emojilib = {};
for (const [emoji, slug] of Object.entries(emojilibAll)) {
  const code = [...emoji].map((c) => c.codePointAt(0)?.toString(16)).filter(Boolean).join("-");
  if (code && fluentSet.has(`${code}.webp`)) emojilib[emoji] = slug;
}

const packsOut = resolve(outDir, "chat-packs");
mkdirSync(resolve(packsOut, "blobcat"), { recursive: true });
mkdirSync(resolve(packsOut, "fluent-3d"), { recursive: true });
for (const f of blobcatFiles) cpSync(join(blobcatDir, f), resolve(packsOut, "blobcat", f));
for (const f of fluentFiles) cpSync(join(fluentDir, f), resolve(packsOut, "fluent-3d", f));
writeFileSync(resolve(packsOut, "manifest.json"), JSON.stringify({ blobcatFiles, fluentFiles, emojilib }));

const headersFile = [
  "/assets/*",
  "  Cache-Control: public, max-age=31536000, immutable",
  "  X-Content-Type-Options: nosniff",
  "",
  "/fonts/*",
  "  Cache-Control: public, max-age=604800, immutable",
  "  X-Content-Type-Options: nosniff",
  "",
  "/img/*",
  "  Cache-Control: public, max-age=3600, stale-while-revalidate=86400",
  "  X-Content-Type-Options: nosniff",
  "",
  "/favicon.ico",
  "  Cache-Control: public, max-age=3600, stale-while-revalidate=86400",
  "  X-Content-Type-Options: nosniff",
  "",
  "/favicon.png",
  "  Cache-Control: public, max-age=3600, stale-while-revalidate=86400",
  "  X-Content-Type-Options: nosniff",
  "",
  "/css/*",
  "  Cache-Control: public, max-age=0, must-revalidate",
  "  X-Content-Type-Options: nosniff",
  "",
].join("\n");
writeFileSync(resolve(outDir, "_headers"), headersFile);

console.log(
  `[cf-dist] Assembled Cloudflare static assets into dist/ (+${blobcatFiles.length + fluentFiles.length} chat pack files)`,
);


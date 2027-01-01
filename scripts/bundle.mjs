// Bundle only static assets for a host with its own /api/research/ai handler.
// Pass the path to the host's Rolldown 1.2.1 executable. No network access.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const dest = resolve(root, "dist");
mkdirSync(dest, { recursive: true });
for (const f of [
  "index.html",
  "map.css",
  "campus.bin",
  "pilot.html",
  "eye.webp",
  "square.webp",
  "library.webp",
  "portraits.webp",
])
  copyFileSync(resolve(root, "public", f), resolve(dest, f));
execFileSync(
  process.argv[2] || "rolldown",
  [
    "public/app.mjs",
    "--format",
    "esm",
    "--minify",
    "--file",
    "dist/app.mjs",
    "--banner",
    "// AfterClass • https://github.com/nabilalharethi/afterclass",
  ],
  { cwd: root, stdio: "inherit" },
);

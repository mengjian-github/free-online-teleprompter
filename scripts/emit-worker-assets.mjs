// Postbuild: emits assets.json — every file Next exported under dist/,
// base64-encoded, so the Worker can serve the whole site without an R2
// binding. It runs after `next build` (package.json "postbuild").
import { readdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");

async function walk(dir) {
  const out = [];
  for (const name of await readdir(dir)) {
    const full = path.join(dir, name);
    const info = await stat(full);
    if (info.isDirectory()) out.push(...(await walk(full)));
    else out.push({ full, rel: path.relative(DIST, full).split(path.sep).join("/") });
  }
  return out;
}

/** Export route key for a dist file: "/contact/" for the page, "/a.js" for a file. */
function routeKey(rel) {
  if (rel.startsWith("_next/") || rel.includes(".")) {
    // Build output: served under its own path (a page's .html is the page).
    if (rel === "index.html") return "/";
    if (rel.endsWith("/index.html")) return "/" + rel.slice(0, -"/index.html".length) + "/";
    return "/" + rel;
  }
  // Extensionless directory page (Next writes "/contact" for "/contact/").
  return "/" + rel + "/";
}

async function main() {
  try {
    await stat(DIST);
  } catch {
    console.error("emit-worker-assets: dist/ not found — run `npm run build` first.");
    process.exit(1);
  }
  const files = await walk(DIST);
  const routes = {};
  for (const { full, rel } of files) {
    const buf = await readFile(full);
    // Key pages under their route; keep the raw key too when they differ,
    // so a lookup by file path still resolves.
    const key = routeKey(rel);
    routes[key] = { bytes: buf.toString("base64"), len: buf.byteLength };
    if (key !== "/" + rel && routes["/" + rel] === undefined) {
      routes["/" + rel] = routes[key];
    }
  }
  let notFound = routes["/404/"]?.bytes ?? routes["/404.html"]?.bytes ?? "";
  if (!notFound) {
    const f = files.find((f) => f.rel === "404.html" || f.rel === "404/index.html");
    if (f) notFound = (await readFile(f.full)).toString("base64");
  }
  const payload = { routes, notFound };
  await writeFile(path.join(ROOT, "assets.json"), JSON.stringify(payload));
  const count = Object.keys(routes).length;
  console.log(`assets.json: ${count} routes, 404 ${Math.round(Buffer.from(notFound, "base64").length / 1024)}KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

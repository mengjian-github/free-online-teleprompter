// Serves the site's exported pages and build assets from the map in assets.json.
//
// A path with no extension is a page and must carry its trailing slash; the
// slash redirect below sends the slashless form to it (transport rule:
// slash_redirect). A path with an extension is a file. A page or file with no
// entry answers with the exported 404 page (404), never a blank answer.
//
// `opts.isPreview` adds the preview noindex marker (transport rule:
// preview_noindex) to pages of a preview host; production pages carry none.
export function serveStatic(request, assets, opts = {}) {
  const url = new URL(request.url);
  const rawPath = decodeURIComponent(url.pathname);
  const lastSegment = rawPath.split("/").pop() ?? "";
  const isFile = lastSegment.includes(".");

  if (!isFile) {
    if (rawPath === "/") return entry(assets, "/", opts) ?? notFound(assets);
    if (rawPath.endsWith("/")) return entry(assets, rawPath, opts) ?? notFound(assets);
    // No trailing slash: redirect to the slash form (308, same origin + query).
    return redirect(rawPath + "/" + url.search);
  }

  return entry(assets, rawPath, opts) ?? notFound(assets);
}

/** Serve one exact map entry, or null when it is not in the export. */
function entry(assets, path, opts) {
  const hit = assets.routes[path];
  if (!hit) return null;
  // The map's bytes are base64 (JSON cannot carry binary). Decode with
  // Buffer, which the Worker runtime provides; `new Uint8Array(string)`
  // would make every entry an empty body.
  const body = Buffer.from(hit.bytes, "base64");
  const headers = {
    "content-type": contentTypes(path),
    "content-length": String(body.byteLength),
  };
  // A hashed build asset is immutable for a year (transport rule:
  // hashed_asset_cache). The file names under /_next/static/ carry their
  // content hash, so the browser may keep them. HTML never gets this.
  if (path.startsWith("/_next/static/")) {
    headers["cache-control"] = "public, max-age=31536000, immutable";
  }
  // A preview build carries the noindex marker on every page it serves
  // (the preview build's robots meta also says noindex).
  if (opts.isPreview && headers["content-type"] === "text/html; charset=utf-8") {
    headers["x-robots-tag"] = "noindex, nofollow";
  }
  // Workers Answers strips transfer encoding from streamed bodies, so a
  // streamed page answers with an empty body on this host. Send whole.
  return new Response(body, { status: 200, headers });
}

function redirect(to) {
  return new Response(null, {
    status: 308,
    headers: { location: to },
  });
}

function notFound(assets) {
  const body = Buffer.from(assets.notFound ?? "", "base64");
  if (body.byteLength === 0) {
    return new Response("Not found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return new Response(body, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function contentTypes(path) {
  const lower = path.toLowerCase();
  // A page's map key is its route ("/", "/contact/"), not a ".html" path;
  // a route without a file extension is an HTML page, never a download.
  if (lower === "/" || lower.endsWith("/")) return "text/html; charset=utf-8";
  if (lower.endsWith(".html")) return "text/html; charset=utf-8";
  if (lower.endsWith(".css")) return "text/css; charset=utf-8";
  if (lower.endsWith(".js") || lower.endsWith(".mjs"))
    return "text/javascript; charset=utf-8";
  if (lower.endsWith(".json")) return "application/json; charset=utf-8";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg"))
    return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".avif")) return "image/avif";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".ico")) return "image/x-icon";
  if (lower.endsWith(".woff2")) return "font/woff2";
  if (lower.endsWith(".woff")) return "font/woff";
  if (lower.endsWith(".ttf")) return "font/ttf";
  if (lower.endsWith(".txt")) return "text/plain; charset=utf-8";
  if (lower.endsWith(".xml")) return "application/xml; charset=utf-8";
  if (lower.endsWith(".webmanifest")) return "application/manifest+json";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return "application/octet-stream";
}

export default { serveStatic };

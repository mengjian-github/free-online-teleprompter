import { handleApi, fulfillStripeEvent } from "./backend/site-api.mjs";
import { handleShipsiteAuth } from "./lib/shipsite-auth.mjs";
import { handleShipsiteRelay } from "./lib/shipsite-relay.mjs";
import { withRuntimeHeaders } from "./backend/headers.mjs";
import { serveStatic } from "./backend/static-assets.mjs";
// Built into the Worker bundle by the postbuild step (dist/ → assets.json):
// every exported file of the site, served raw with its own content-type.
// A path with no entry is unknown and answers with the exported 404 page.
import assets from "./assets.json" with { type: "json" };
const ASSETS = assets;

// Export shapes differ by Next config: the 404 page is either "404.html" or
// "404/index.html". Give the router the "/404/" key either way, or an unknown
// path would answer an empty 404.
if (ASSETS.routes["/404.html"]) ASSETS.routes["/404/"] = ASSETS.routes["/404.html"];
if (ASSETS.routes["/404/index.html"]) ASSETS.routes["/404/"] = ASSETS.routes["/404/index.html"];
if (!ASSETS.notFound) ASSETS.notFound = ASSETS.routes["/404/"]?.bytes ?? "";

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extra },
  });
}

function pageResponse(request, status, headers, bytes, isPreview) {
  // `bytes` arrives base64 (assets.json); Buffer decodes it in the runtime.
  const body = typeof bytes === "string" ? Buffer.from(bytes, "base64") : new Uint8Array(bytes);
  const res = new Response(body, { status, headers });
  return withRuntimeHeaders(request, res, isPreview);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const isPreview = env.SHIPSITE_ENVIRONMENT === "preview";

    // Platform sign-in bridge and Stripe relay mounts run first, before the
    // site's own handlers and static fallback. Both return null when the path
    // is not theirs. Never fall back to the site's direct Google handler on a
    // broker error.
    try {
      const authResponse = await handleShipsiteAuth(request, env, { projectId: env.SHIPSITE_PROJECT_ID });
      if (authResponse) return withRuntimeHeaders(request, authResponse, isPreview);

      const relayResponse = await handleShipsiteRelay(request, env, {
        projectId: env.SHIPSITE_PROJECT_ID,
        fulfill: (event, e) => fulfillStripeEvent(event, e),
      });
      if (relayResponse) return withRuntimeHeaders(request, relayResponse, isPreview);
    } catch (err) {
      console.error("auth/relay mount error", err);
      const accept = request.headers.get("Accept") ?? "";
      if (url.pathname.startsWith("/api/auth/") && !request.headers.get("Content-Type")?.includes("application/json") && (accept.includes("text/html") || request.headers.get("sec-fetch-mode") === "navigate")) {
        return withRuntimeHeaders(request, Response.redirect(`${url.origin}/?sign_in=auth_unavailable`, 302), isPreview);
      }
      return withRuntimeHeaders(request, json({ error: "auth_unavailable" }, 503), isPreview);
    }

    // In production the workers.dev host answers with a 301 to the site's own
    // domain (same path + query). The preview never redirects.
    if (!isPreview && env.NEXT_PUBLIC_SITE_URL) {
      const siteUrl = new URL(env.NEXT_PUBLIC_SITE_URL);
      if (
        url.hostname.endsWith(".workers.dev") &&
        url.hostname !== siteUrl.hostname
      ) {
        return withRuntimeHeaders(
          request,
          Response.redirect(`${siteUrl.origin}${url.pathname}${url.search}`, 301),
          isPreview,
        );
      }
    }

    // API routes first.
    if (url.pathname.startsWith("/api/")) {
      try {
        return withRuntimeHeaders(request, await handleApi(request, env, ctx), isPreview);
      } catch (err) {
        console.error("api error", err);
        return withRuntimeHeaders(
          request,
          json({ error: { code: "internal_error", message: "This request could not be completed. Please try again." } }, 500),
          isPreview,
        );
      }
    }

    // Static pages and assets (pages, images, robots, sitemap, indexnow key,
    // favicon, _next files) come from the built assets map. serveStatic
    // answers the slashless page form with a 308 to its slash form, and an
    // unknown path with the exported 404 page (HTML, not a blank answer).
    const asset = serveStatic(request, ASSETS, { isPreview });
    return withRuntimeHeaders(request, asset, isPreview);
  },
};

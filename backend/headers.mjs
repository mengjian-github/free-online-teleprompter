// Runtime headers for pages the Worker serves (worker.mjs). The API routes
// answer with their own JSON headers in backend/site-api.mjs.
//
// Every https response carries HSTS and nosniff (transport rule:
// security_headers). A preview carries the noindex robots tag on every page
// and redirect (preview_noindex); production does not.

const SITE_HOSTS = /(^|\.)freeonlineteleprompter\.net$/;

/** @param {string} hostname */
function isProductionHost(hostname) {
  return SITE_HOSTS.test(hostname);
}

/**
 * The header set the site sends with every response.
 * @param {string} hostname  the request host
 * @param {boolean} isPreview  whether this build/environment is the preview
 * @param {HeadersInit} [extra]  headers the response already sets (they win)
 */
export function SHIPSITE_RUNTIME_HEADERS(hostname, isPreview, extra = {}) {
  const preview =
    (isPreview === undefined || isPreview === null ? !isProductionHost(hostname) : isPreview) &&
    !isProductionHost(hostname);
  return {
    "x-content-type-options": "nosniff",
    "strict-transport-security": "max-age=15552000; includeSubDomains",
    ...(preview ? { "x-robots-tag": "noindex, nofollow" } : {}),
    ...extra,
  };
}

/**
 * A copy of the response's headers with this site's runtime headers set on it.
 * @param {Request} request
 * @param {Response} response
 * @param {boolean} isPreview  the Worker's environment (env.SHIPSITE_ENVIRONMENT === "preview")
 */
export function withRuntimeHeaders(request, response, isPreview) {
  const url = new URL(request.url);
  const headers = new Headers(response.headers);
  const runtime = SHIPSITE_RUNTIME_HEADERS(
    url.hostname,
    isPreview,
    Object.fromEntries(headers),
  );
  for (const [key, value] of Object.entries(runtime)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default { SHIPSITE_RUNTIME_HEADERS, withRuntimeHeaders };

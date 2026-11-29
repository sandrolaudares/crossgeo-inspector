/**
 * The Mapillary viewer (mapillary-js) runs in the browser and needs a client token,
 * so the token cannot be fully hidden. This route only answers same-site requests
 * coming from the app's own pages, never caches, and refuses direct or cross-site calls.
 * Use a Mapillary *client* token with read-only scope in MAPILLARY_TOKEN.
 */
export function GET(request: Request) {
  const token = process.env.MAPILLARY_TOKEN ?? null;
  const headers = { "Cache-Control": "no-store", Vary: "Referer, Sec-Fetch-Site" };
  if (!isSameSite(request)) {
    return Response.json({ token: null, error: "Somente para o próprio aplicativo." }, { status: 403, headers });
  }
  return Response.json({ token }, { headers });
}

function isSameSite(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const referer = request.headers.get("referer");
  if (!host || !referer) return false;
  try {
    return new URL(referer).host === host;
  } catch {
    return false;
  }
}

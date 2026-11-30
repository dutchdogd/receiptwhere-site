// Security headers the course Functions set on every response they return. Cloudflare
// does not apply public/_headers to Function responses, so they are repeated here;
// course-edge/router.test.mjs checks they equal the /* and /first-year-guide/* rules in
// public/_headers. Same CSP as the site except form-action 'self' (Chat, 2026-11-29):
// still no script.
export const COURSE_CSP =
  "default-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'self'; script-src 'none'; " +
  "object-src 'none'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; " +
  "upgrade-insecure-requests";

export const SECURITY_HEADERS = {
  "Content-Security-Policy": COURSE_CSP,
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "X-Frame-Options": "DENY",
};

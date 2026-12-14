// Security headers the course Functions set on every response they return. Cloudflare
// does not apply public/_headers to Function responses, so they are repeated here;
// course-edge/router.test.mjs checks they equal the /* and /first-year-guide/* rules in
// public/_headers. Same CSP as the site except form-action 'self' (Chat, 2026-11-29):
// still no script. Referrer-Policy same-origin, not no-referrer: under no-referrer
// browsers send "Origin: null" on our own form POSTs and the same-origin check in
// router.js refuses them (2026-12-11). No referrer still leaves for another site.
export const COURSE_CSP =
  "default-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'self'; script-src 'none'; " +
  "object-src 'none'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; " +
  "upgrade-insecure-requests";

export const SECURITY_HEADERS = {
  "Content-Security-Policy": COURSE_CSP,
  "Referrer-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "X-Frame-Options": "DENY",
};

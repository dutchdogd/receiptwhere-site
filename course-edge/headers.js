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

/** Search rule for every course (Chat, 2026-12-13): only a course's landing page may
    be indexed. Every other path under the course (learn/*, verify, unsubscribe,
    check-inbox, link-expired, error, certificate/*, delete, unsubscribed, deleted,
    access, signup, and any later page) is personal, transactional or gated, so every
    response there carries X-Robots-Tag, redirects and plain-text answers included.
    Derived from the course's base, so a new course inherits it. public/_headers
    repeats it per course; tools/check_course_noindex.py fails the build if a course
    lacks it there or a built personal page lacks the meta tag. */
export const NOINDEX = "noindex, nofollow";
/** The landing page too is noindex on a *.pages.dev host (previews and the production
    alias duplicate receiptwhere.com; public/_headers' alias rule does not reach Function
    responses). */
export function robotsTag(sub, hostname = "") {
  return sub === "" && !hostname.endsWith(".pages.dev") ? null : NOINDEX;
}

/** The personal paths under every course, as public/_headers patterns (relative to the
    course base). Every built page under a course other than its landing page must match
    one; tools/check_course_noindex.py checks this and the _headers blocks. */
export const PERSONAL_PATHS = [
  "learn/*", "verify", "verify/*", "unsubscribe", "unsubscribe/*", "check-inbox/*",
  "link-expired/*", "error/*", "certificate/*", "unsubscribed/*", "deleted/*",
  "access", "access/*", "signup",
];

export const SECURITY_HEADERS = {
  "Content-Security-Policy": COURSE_CSP,
  "Referrer-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "X-Frame-Options": "DENY",
};

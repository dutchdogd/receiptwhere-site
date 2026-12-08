// Cloudflare Pages Function for everything under /first-year-guide/. The logic lives in
// course-edge/router.js. Deployed only with a launch-stage build (tools/pages_deploy.sh).
import { handle } from "../../course-edge/router.js";

export const onRequest = (context) =>
  handle(context.request, context.env, {
    fetch: (input, init) => fetch(input, init),
    HTMLRewriter,
    waitUntil: (p) => context.waitUntil(p),
  });

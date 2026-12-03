// Cloudflare Pages Function for everything under /beyond-the-receipt/ (Course 2). The
// logic lives in course-edge/router.js. Deployed only with a launch-stage build in which
// courses.enabled lists the course (tools/pages_deploy.sh); as a last check it answers
// 404 unless the deploy's own copy of that list (enabled.generated.js, written by
// pages_deploy.sh from courses.enabled) switches the course on.
import { handle } from "../../course-edge/router.js";
import { COURSE2, isOn } from "../../course-edge/courses.js";
import { ENABLED } from "../../course-edge/enabled.generated.js";

export const onRequest = (context) => {
  if (!isOn(COURSE2, new Set(ENABLED))) return new Response("Not found", { status: 404 });
  return handle(context.request, context.env, {
    fetch: (input, init) => fetch(input, init),
    HTMLRewriter,
    waitUntil: (p) => context.waitUntil(p),
  }, COURSE2);
};

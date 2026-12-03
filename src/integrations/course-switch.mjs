// Course switch (Chat, 2026-12-02). A course with a `switch` in course-edge/courses.js
// is live only when courses.enabled lists it. After the build, a course that is off is
// removed whole: its pages (dist/<slug>/) and its files (dist/course/<slug>/). Runs
// before pruneAssets(), which then deletes the stylesheet only its pages used. Links to
// it and its sitemap entry are left out at render time (src/lib/course-switch.mjs).
// A pre-launch build removes every course anyway (stage()). tools/check_stage.py checks
// the result.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COURSES, isOn, parseEnabled } from "../../course-edge/courses.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export default function courseSwitch() {
  return {
    name: "course-switch",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const enabled = parseEnabled(fs.readFileSync(path.join(ROOT, "courses.enabled"), "utf8"));
        for (const course of Object.values(COURSES)) {
          const on = isOn(course, enabled);
          logger.info(`${course.slug}: ${on ? "on" : "off (not in courses.enabled)"}`);
          if (on) continue;
          for (const rel of [course.slug, path.join("course", course.slug)]) {
            fs.rmSync(path.join(out, rel), { recursive: true, force: true });
          }
        }
      },
    },
  };
}

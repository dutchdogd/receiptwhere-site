// Build-time reading of courses.enabled and site.stage (Node only; the edge layer gets
// the same answer from course-edge/enabled.generated.js, written at deploy).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COURSES, isOn, parseEnabled } from "../../course-edge/courses.js";

const ROOT = process.cwd();

export function enabledCourses() {
  return parseEnabled(readFileSync(join(ROOT, "courses.enabled"), "utf8"));
}

export function siteStage() {
  return readFileSync(join(ROOT, "site.stage"), "utf8").trim();
}

/** A course is live in this build: launch stage, and switched on if it has a switch. */
export function courseLive(slug) {
  const course = COURSES[slug];
  if (!course) throw new Error(`unknown course ${slug}`);
  return siteStage() === "launch" && isOn(course, enabledCourses());
}

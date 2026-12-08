// Course registry: the structure of each course, never its copy (titles, taglines and
// the disclaimer come from each course's index.md). Used by the Astro pages
// (src/lib/course.ts), the build (src/integrations/stage.mjs, sitemap), the edge layer
// (course-edge/router.js) and the deploy (tools/pages_deploy.sh via courses.enabled).
//
// A course with a `switch` is built and deployed only in launch builds AND when its slug
// is listed in courses.enabled (repo root). Course 1 has none: it follows site.stage.

export const COURSES = {
  "first-year-guide": {
    slug: "first-year-guide",
    base: "/first-year-guide",
    items: 8, // modules; no final project
    projectItem: null,
    cookie: "rw_course",
    collections: { guide: "courseGuide", modules: "courseModules" },
    videoPath: (n) => `/course/module-${n}.mp4`,
    videoOptional: false,
    sections: ["goal", "article", "example", "today", "helps", "sources"],
    required: ["goal", "article", "example", "today", "helps"],
    certificateLine: null, // the certificate says "A free course in N modules from ReceiptWhere"
    next: "beyond-the-receipt", // "Next: ..." on the all-done block, when that course is on
    switch: null,
    inlineSvg: {},
  },
  "beyond-the-receipt": {
    slug: "beyond-the-receipt",
    base: "/beyond-the-receipt",
    items: 9, // 8 modules + the final project
    projectItem: 9,
    cookie: "rw_course_btr",
    collections: { guide: "btrGuide", modules: "btrModules", project: "btrProject" },
    videoPath: (n) => `/course/beyond-the-receipt/module-${n}.mp4`,
    videoOptional: true, // video: "" until supplied
    sections: ["goal", "article", "example", "exercise", "takeaway", "helps", "sources"],
    required: ["goal", "article", "example", "exercise", "takeaway", "helps"],
    certificateLine: "Course 2 of the Smart Business Records Program",
    next: null,
    switch: "beyond-the-receipt",
    // Charts referenced as images in the Markdown, rendered inline (site fonts, token
    // colours via CSS classes): image src -> file in the course's content folder.
    inlineSvg: { "/course/beyond-the-receipt/primer-price.svg": "primer-price.svg" },
  },
};

export const COURSE1 = COURSES["first-year-guide"];
export const COURSE2 = COURSES["beyond-the-receipt"];

/** URL slug of item n: "module-n", or "final-project" for the project item. */
export function itemSlug(course, n) {
  return n === course.projectItem ? "final-project" : `module-${n}`;
}

/** Slugs listed in a courses.enabled text: one per line, # comments and blanks ignored. */
export function parseEnabled(text) {
  return new Set(
    String(text ?? "")
      .split(/\r?\n/)
      .map((l) => l.replace(/#.*/, "").trim())
      .filter(Boolean),
  );
}

/** True when a course is on, given the enabled set (Course 1 is always on). */
export function isOn(course, enabled) {
  return !course.switch || enabled.has(course.switch);
}

import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import courseSwitch from "./src/integrations/course-switch.mjs";
import pruneAssets from "./src/integrations/prune-assets.mjs";
import stage from "./src/integrations/stage.mjs";
import llmsFull from "./src/integrations/llms-full.mjs";

// Static output only. public/ is copied into dist/ byte for byte; that is how the
// protected files (see protected.sha256) are carried over unchanged.
export default defineConfig({
  site: "https://receiptwhere.com",
  output: "static",
  trailingSlash: "always",
  build: {
    format: "directory",
    // Never inline CSS: the CSP is style-src 'self' with no 'unsafe-inline'.
    inlineStylesheets: "never",
  },
  markdown: {
    // Shiki writes inline style="" attributes, which the CSP blocks. Code blocks are
    // styled from site.css instead.
    syntaxHighlight: false,
  },
  // courseSwitch() removes a course that courses.enabled does not switch on; it runs
  // before pruneAssets(), which deletes dist/_astro files nothing refers to (e.g. a
  // draft's cover, or a switched-off course's stylesheet). stage() must stay last: in a
  // pre-launch build it cuts dist/ down to the files live today (site.stage).
  // llmsFull() writes /llms-full.txt from the built pages, after courseSwitch() has
  // removed any switched-off course.
  integrations: [mdx(), courseSwitch(), llmsFull(), pruneAssets(), stage()],
  // No dev toolbar, no telemetry-style extras in the built site.
  devToolbar: { enabled: false },
});

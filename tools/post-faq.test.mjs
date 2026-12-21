// src/lib/post-faq.ts: a post's "Common questions" as an FAQPage (Chat, 2026-12-21: a
// section that ends at a Markdown rule, before the disclaimer, not at a heading).
// Run: node --test tools/post-faq.test.mjs (Node 24 strips the TypeScript types).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { postQuestions, postFaqPage } from "../src/lib/post-faq.ts";

const QS = `## Common questions

**First question?**
First answer.

**Second question?**
Second answer, with [a link](/blog/x/).
`;
const DISCLAIMER = `
*This article is general education about record keeping. It is not tax advice.*

**Sources**

- IRS, "Estimated taxes": https://www.irs.gov/
`;

test("the section ends at a --- rule: the disclaimer and sources are not questions", () => {
  const qs = postQuestions(QS + "\n---\n" + DISCLAIMER);
  assert.deepEqual(qs.map((q) => q.q), ["First question?", "Second question?"]);
  assert.equal(qs[1].a, "Second answer, with a link.");
});

test("other rule spellings (***, ___, - - -) also end the section", () => {
  for (const rule of ["***", "___", "- - -", "-----"]) {
    assert.equal(postQuestions(QS + "\n" + rule + "\n" + DISCLAIMER).length, 2, rule);
  }
});

test("the section still ends at the next ## heading", () => {
  const qs = postQuestions(QS + "\n## Learn more, for free\n\nNot a question.\n");
  assert.equal(qs.length, 2);
});

test("without a rule or heading, the disclaimer paragraph is rejected", () => {
  assert.throws(() => postQuestions(QS + DISCLAIMER), /not a bold question \+ answer/);
});

test("a non-question paragraph before the rule is still rejected", () => {
  assert.throws(() => postQuestions(QS + "\nJust a sentence.\n\n---\n" + DISCLAIMER), /not a bold question/);
});

test("the year-end checklist article: four questions, none from the disclaimer", () => {
  const md = readFileSync(new URL("../src/content/blog/year-end-checklist-small-business-records.mdx", import.meta.url), "utf8");
  const faq = postFaqPage(md.split(/^---$/m).slice(2).join("---"), "https://receiptwhere.com/blog/x/");
  assert.equal(faq.mainEntity.length, 4);
  assert.equal(faq.mainEntity[3].name, "When is the best time to do this checklist?");
  assert.ok(faq.mainEntity.every((q) => !/general education|Sources/.test(q.acceptedAnswer.text)));
});

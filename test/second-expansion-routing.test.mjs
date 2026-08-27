import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  analyseJobQuestions,
  calculateReadiness,
  findServices,
  suggestedQuestionsFor,
} from "../public/core.js";

const catalog = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8"));
const parseJsonl = (text) => text
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const cases = parseJsonl(await readFile(new URL("./second-expansion-prompts.jsonl", import.meta.url), "utf8"));
const firstExpansion = parseJsonl(await readFile(new URL("./expanded-real-world-prompts.jsonl", import.meta.url), "utf8"));
const original = JSON.parse(await readFile(new URL("./real-world-prompts.json", import.meta.url), "utf8"));
const serviceIds = new Set(catalog.services.map(({ id }) => id));
const earlierUrls = new Set([...original, ...firstExpansion].map(({ sourceUrl }) => sourceUrl));
const genericFallbackLabels = new Set([
  "What size or quantity is involved?",
  "What is the current condition?",
  "Is there anything important about access?",
]);

test("the second DIYnot expansion contains 200 new, traceable, quote-style scenarios", () => {
  assert.equal(cases.length, 200);
  assert.equal(new Set(cases.map(({ category }) => category)).size, 17);
  assert.equal(new Set(cases.map(({ sourceUrl }) => sourceUrl)).size, cases.length);
  assert.equal(new Set(cases.map(({ prompt }) => prompt)).size, cases.length);
  assert.ok(cases.every(({ prompt }) => prompt.length >= 80));
  assert.ok(cases.every(({ sourceUrl }) => /^https:\/\/www\.diynot\.com\/diy\/threads\//.test(sourceUrl)));
  assert.ok(cases.every(({ sourceUrl }) => !earlierUrls.has(sourceUrl)));
  assert.ok(cases.every(({ expectedAny }) => expectedAny.length > 0 && expectedAny.every((id) => serviceIds.has(id))));
});

for (const example of cases) {
  test(`second expansion route: ${example.prompt.slice(0, 62)}…`, () => {
    const match = findServices(example.prompt, catalog.services);
    assert.ok(match.candidates.length > 0);
    assert.ok(
      example.expectedAny.includes(match.candidates[0].id),
      `expected one of ${example.expectedAny.join(", ")}; got ${match.candidates.map(({ id }) => id).join(", ")}`,
    );
    assert.ok(match.suggestedServiceId, "a detailed single-job description should reveal its route without a forced category choice");
    assert.ok(match.candidates.every(({ url }) => url.startsWith("https://here4homes.uk/trades/")));

    const service = catalog.services.find(({ id }) => id === match.candidates[0].id);
    const questionAnalysis = analyseJobQuestions(service, example.prompt, {});
    const suggested = suggestedQuestionsFor(service, example.prompt, {}, 3);
    assert.ok(questionAnalysis.every(({ optional }) => optional));
    assert.ok(suggested.length <= 3);
    assert.ok(suggested.every(({ resolved }) => !resolved));
    assert.ok(
      suggested.every(({ label }) => !genericFallbackLabels.has(label)),
      `generic fallback prompt exposed for ${service.id}: ${suggested.map(({ label }) => label).join(" | ")}`,
    );

    const readiness = calculateReadiness({
      selectedService: service,
      details: { description: example.prompt, answers: {} },
      postcodeCheck: {},
      permission: {},
    });
    assert.equal(readiness.gates.find(({ id }) => id === "description").passed, true);
  });
}

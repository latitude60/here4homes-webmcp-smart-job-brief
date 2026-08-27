import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { analyseJobQuestions, calculateReadiness, findServices } from "../public/core.js";

const catalog = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8"));
const cases = JSON.parse(await readFile(new URL("./real-world-prompts.json", import.meta.url), "utf8"));

test("the real-world corpus is broad, paraphrased and traceable", () => {
  assert.ok(cases.length >= 50);
  assert.ok(new Set(cases.map(({ category }) => category)).size >= 10);
  assert.ok(cases.every(({ prompt, sourceUrl, expectedAny }) => prompt.length >= 45 && sourceUrl.startsWith("https://www.diynot.com/") && expectedAny.length));
});

for (const example of cases) {
  test(`routes: ${example.prompt.slice(0, 72)}…`, () => {
    const match = findServices(example.prompt, catalog.services);
    assert.ok(match.candidates.length, "expected at least one candidate");
    assert.ok(
      example.expectedAny.includes(match.candidates[0].id),
      `expected one of ${example.expectedAny.join(", ")}; got ${match.candidates[0].id} (${match.candidates[0].label})`,
    );
    assert.ok(match.suggestedServiceId, "a detailed, unambiguous example should be eligible for progressive routing");
    const service = catalog.services.find(({ id }) => id === match.candidates[0].id);
    assert.ok(analyseJobQuestions(service, example.prompt, {}).every(({ optional }) => optional));
    const readiness = calculateReadiness({
      selectedService: service,
      details: { description: example.prompt, answers: {} },
      postcodeCheck: {},
      permission: {},
    });
    assert.equal(readiness.gates.find(({ id }) => id === "description").passed, true);
  });
}

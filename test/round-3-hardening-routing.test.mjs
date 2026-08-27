import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { findServices } from "../public/core.js";

const catalog = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8"));
const raw = await readFile(new URL("./round-3-hardening-prompts.jsonl", import.meta.url), "utf8");
const normalized = raw.replace(/\r\n/g, "\n");
const cases = normalized
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const serviceIds = new Set(catalog.services.map(({ id }) => id));
const expectedSha256 = "db8e7e13a957942a669c9f84e5ea0d675d6f9b2803a0313cc7d6f422de39fa1f";

function referencedServiceIds(example) {
  if (example.expect.type === "route") return example.expect.acceptable;
  if (example.expect.type === "clarify") return example.expect.acceptableCandidates;
  if (example.expect.type === "multi") return example.expect.jobs.flat();
  return [];
}

test("the round-three hardening corpus remains sealed and structurally valid", () => {
  assert.equal(createHash("sha256").update(normalized).digest("hex"), expectedSha256);
  assert.equal(cases.length, 60);
  assert.deepEqual(cases.map(({ id }) => id), Array.from({ length: 60 }, (_, index) => "R3H" + String(index + 1).padStart(3, "0")));
  assert.equal(new Set(cases.map(({ prompt }) => prompt)).size, cases.length);
  assert.ok(cases.every(({ prompt }) => prompt.length >= 80));
  assert.deepEqual(
    Object.fromEntries(Object.entries(Object.groupBy(cases, ({ cohort }) => cohort)).map(([cohort, examples]) => [cohort, examples.length])),
    {
      revealed_round3: 13,
      route_variant: 18,
      multi_job_variant: 16,
      single_job_compound_variant: 5,
      ambiguity_control: 4,
      advice_control: 4,
    },
  );
  assert.ok(cases.every((example) => referencedServiceIds(example).every((id) => serviceIds.has(id))));
});

for (const example of cases) {
  test("round-three hardening " + example.id + ": " + example.prompt.slice(0, 58) + "…", () => {
    const result = findServices(example.prompt, catalog.services);
    const topId = result.candidates[0]?.id || null;

    if (example.expect.type === "route") {
      assert.ok(example.expect.acceptable.includes(topId), "expected " + example.expect.acceptable.join(", ") + "; got " + result.candidates.map(({ id }) => id).join(", "));
      if (example.expect.confident) assert.equal(result.suggestedServiceId, topId);
    } else if (example.expect.type === "clarify") {
      assert.equal(result.needsClarification, true);
      assert.equal(result.suggestedServiceId, null);
      assert.ok(example.expect.acceptableCandidates.some((id) => result.candidates.some((candidate) => candidate.id === id)));
    } else if (example.expect.type === "multi") {
      const detectedIds = new Set(result.multiJobMatches.map(({ id }) => id));
      assert.ok(example.expect.jobs.every((acceptable) => acceptable.some((id) => detectedIds.has(id))), "detected " + ([...detectedIds].join(", ") || "none"));
      assert.equal(result.needsClarification, true);
      assert.equal(result.suggestedServiceId, null);
    } else if (example.expect.type === "no_route") {
      assert.equal(result.needsClarification, true);
      assert.equal(result.suggestedServiceId, null);
    } else {
      assert.fail("unknown expectation " + example.expect.type);
    }

    if (example.cohort === "single_job_compound_variant") assert.deepEqual(result.multiJobMatches, []);
  });
}

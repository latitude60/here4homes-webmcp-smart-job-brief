import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const catalog = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8"));
const raw = await readFile(new URL("./blind-evaluation-round-5.jsonl", import.meta.url), "utf8");
const normalized = raw.replace(/\r\n/g, "\n");
const cases = parseJsonl(normalized);
const priorSources = [
  ...JSON.parse(await readFile(new URL("./real-world-prompts.json", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./expanded-real-world-prompts.jsonl", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./second-expansion-prompts.jsonl", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./blind-evaluation-prompts.jsonl", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./hardening-prompts.jsonl", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./blind-evaluation-round-2.jsonl", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./round-2-hardening-prompts.jsonl", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./blind-evaluation-round-3.jsonl", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./round-3-hardening-prompts.jsonl", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./blind-evaluation-round-4.jsonl", import.meta.url), "utf8")),
  ...parseJsonl(await readFile(new URL("./round-4-hardening-prompts.jsonl", import.meta.url), "utf8")),
];
const serviceIds = new Set(catalog.services.map(({ id }) => id));
const priorUrls = new Set(priorSources.flatMap(sourceUrlsFor));
const expectedSha256 = "54bfee6bdf469217ccf0d21df9856a7ef353ebfdc675085df9a83549244b77a7";

function parseJsonl(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function sourceUrlsFor(example) {
  return [example.sourceUrl, ...(example.sourceUrls || [])].filter(Boolean);
}

function referencedServiceIds(example) {
  if (example.expect.type === "route") return example.expect.acceptable;
  if (example.expect.type === "clarify") return example.expect.acceptableCandidates;
  if (example.expect.type === "multi") return example.expect.jobs.flat();
  return [];
}

test("round-five blind set remains sealed, fresh and structurally valid", () => {
  assert.equal(createHash("sha256").update(normalized).digest("hex"), expectedSha256);
  assert.equal(cases.length, 50);
  assert.deepEqual(cases.map(({ id }) => id), Array.from({ length: 50 }, (_, index) => "R5B" + String(index + 1).padStart(2, "0")));
  assert.equal(new Set(cases.map(({ prompt }) => prompt)).size, cases.length);
  assert.ok(cases.every(({ prompt }) => prompt.length >= 80));

  const cohortCounts = Object.fromEntries(
    Object.entries(Object.groupBy(cases, ({ cohort }) => cohort))
      .map(([cohort, examples]) => [cohort, examples.length]),
  );
  assert.deepEqual(cohortCounts, {
    unseen_route: 25,
    messy_route: 10,
    ambiguous: 5,
    multi_job: 5,
    out_of_scope: 5,
  });

  const expectedTypeByCohort = {
    unseen_route: "route",
    messy_route: "route",
    ambiguous: "clarify",
    multi_job: "multi",
    out_of_scope: "no_route",
  };
  assert.ok(cases.every((example) => example.expect.type === expectedTypeByCohort[example.cohort]));

  const sourceUrls = cases.flatMap(sourceUrlsFor);
  assert.equal(sourceUrls.length, 45);
  assert.equal(new Set(sourceUrls).size, sourceUrls.length);
  assert.ok(sourceUrls.every((url) => /^https:\/\/www\.diynot\.com\/diy\/threads\/[a-z0-9-]+\.\d+\/$/.test(url)));
  assert.ok(sourceUrls.every((url) => !priorUrls.has(url)));
  assert.ok(cases.every((example) => referencedServiceIds(example).every((id) => serviceIds.has(id))));
  assert.ok(cases.filter(({ cohort }) => cohort === "multi_job").every(({ sourceKind }) => sourceKind === "synthetic-adversarial"));
});

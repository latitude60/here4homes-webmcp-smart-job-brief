import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const catalog = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8"));
const raw = await readFile(new URL("./blind-evaluation-prompts.jsonl", import.meta.url), "utf8");
const original = JSON.parse(await readFile(new URL("./real-world-prompts.json", import.meta.url), "utf8"));
const firstExpansion = await readFile(new URL("./expanded-real-world-prompts.jsonl", import.meta.url), "utf8");
const secondExpansion = await readFile(new URL("./second-expansion-prompts.jsonl", import.meta.url), "utf8");
const normalized = raw.replace(/\r\n/g, "\n");
const cases = normalized
  .split("\n")
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const parseJsonl = (text) => text
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const serviceIds = new Set(catalog.services.map(({ id }) => id));
const developmentUrls = new Set(
  [...original, ...parseJsonl(firstExpansion), ...parseJsonl(secondExpansion)]
    .map(({ sourceUrl }) => sourceUrl),
);
const expectedSha256 = "cda82808b54766c515fa63a1a30ca434049b46265348bb547392f08cc42bc5cd";

function referencedServiceIds(example) {
  if (example.expect.type === "route") return example.expect.acceptable;
  if (example.expect.type === "clarify") return example.expect.acceptableCandidates;
  if (example.expect.type === "multi") return example.expect.jobs.flat();
  return [];
}

test("the frozen blind set retains its reviewed 50-case composition and hash", () => {
  assert.equal(createHash("sha256").update(normalized).digest("hex"), expectedSha256);
  assert.equal(cases.length, 50);
  assert.equal(new Set(cases.map(({ id }) => id)).size, cases.length);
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

  const sourceUrls = cases.flatMap(({ sourceUrl }) => sourceUrl ? [sourceUrl] : []);
  assert.equal(sourceUrls.length, 45);
  assert.equal(new Set(sourceUrls).size, sourceUrls.length);
  assert.ok(sourceUrls.every((url) => /^https:\/\/www\.diynot\.com\/diy\/threads\/[a-z0-9-]+\.\d+\/$/.test(url)));
  assert.ok(sourceUrls.every((url) => !developmentUrls.has(url)));
  assert.ok(cases.every((example) => referencedServiceIds(example).every((id) => serviceIds.has(id))));
});

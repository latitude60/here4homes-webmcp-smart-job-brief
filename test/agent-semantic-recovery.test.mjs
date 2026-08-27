import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { findServices } from "../public/core.js";

const catalog = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8"));
const cases = (await readFile(new URL("./agent-semantic-recovery-round-5.jsonl", import.meta.url), "utf8"))
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line));

test("the agent semantic-recovery corpus is complete and uses valid service IDs", () => {
  const serviceIds = new Set(catalog.services.map(({ id }) => id));
  assert.equal(cases.length, 20);
  assert.deepEqual(cases.map(({ id }) => id), Array.from({ length: 20 }, (_, index) => "ASR" + String(index + 1).padStart(2, "0")));
  assert.ok(cases.every(({ acceptable }) => acceptable.every((id) => serviceIds.has(id))));
});

for (const example of cases) {
  test("agent service-intent search " + example.id + " recovers " + example.sourceCase, () => {
    const result = findServices(example.serviceQuery, catalog.services, 8);
    const topId = result.candidates[0]?.id || null;
    assert.ok(example.acceptable.includes(topId), "expected " + example.acceptable.join(", ") + "; got " + result.candidates.map(({ id }) => id).join(", "));
  });
}

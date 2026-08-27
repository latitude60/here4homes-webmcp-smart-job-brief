import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { findServices } from "../public/core.js";

const catalog = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8"));
const fileArgument = process.argv.find((argument) => argument.startsWith("--file="));
const corpusFile = fileArgument?.slice("--file=".length) || "test/blind-evaluation-prompts.jsonl";
if (!/^test\/[a-z0-9._-]+\.jsonl$/i.test(corpusFile)) {
  throw new Error(`Corpus must be a JSONL file directly inside test/: ${corpusFile}`);
}
const raw = await readFile(new URL(`../${corpusFile}`, import.meta.url), "utf8");
const cases = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => JSON.parse(line));
const corpusSha256 = createHash("sha256").update(raw).digest("hex");

function evaluate(example) {
  const result = findServices(example.prompt, catalog.services);
  const topId = result.candidates[0]?.id || null;
  const expectation = example.expect;
  let passed = false;
  let detail = "";

  if (expectation.type === "route") {
    const routePassed = expectation.acceptable.includes(topId);
    const confidencePassed = expectation.confident !== true || result.suggestedServiceId === topId;
    passed = routePassed && confidencePassed;
    detail = `top=${topId || "none"}; suggested=${result.suggestedServiceId || "none"}`;
  } else if (expectation.type === "clarify") {
    const candidateIds = result.candidates.map(({ id }) => id);
    passed = result.needsClarification === true
      && !result.suggestedServiceId
      && expectation.acceptableCandidates.some((id) => candidateIds.includes(id));
    detail = `clarify=${result.needsClarification}; candidates=${candidateIds.join(",") || "none"}`;
  } else if (expectation.type === "multi") {
    const detectedIds = new Set(result.multiJobMatches.map(({ id }) => id));
    passed = expectation.jobs.every((acceptable) => acceptable.some((id) => detectedIds.has(id)));
    detail = `multi=${[...detectedIds].join(",") || "none"}`;
  } else if (expectation.type === "no_route") {
    passed = result.needsClarification === true && !result.suggestedServiceId;
    detail = `clarify=${result.needsClarification}; top=${topId || "none"}; suggested=${result.suggestedServiceId || "none"}`;
  } else {
    detail = `unknown expectation ${expectation.type}`;
  }

  return {
    id: example.id,
    cohort: example.cohort,
    expectation: expectation.type,
    passed,
    detail,
    prompt: example.prompt,
  };
}

const results = cases.map(evaluate);
const cohorts = Object.values(results.reduce((summary, result) => {
  const row = summary[result.cohort] ||= { cohort: result.cohort, total: 0, passed: 0 };
  row.total += 1;
  row.passed += Number(result.passed);
  return summary;
}, {}));
const report = {
  generatedAt: new Date().toISOString(),
  corpusFile,
  corpusSha256,
  total: results.length,
  passed: results.filter(({ passed }) => passed).length,
  cohorts,
  failures: results.filter(({ passed }) => !passed),
};

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ ...report, results }, null, 2));
} else {
  console.log(`Corpus: ${report.corpusFile}`);
  console.log(`Blind set SHA-256: ${report.corpusSha256}`);
  console.log(`Blind result: ${report.passed}/${report.total}`);
  console.table(cohorts);
  for (const failure of report.failures) {
    console.log(`\n${failure.id} [${failure.cohort}] ${failure.detail}`);
    console.log(failure.prompt);
  }
}

if (process.argv.includes("--strict") && report.passed !== report.total) process.exitCode = 1;

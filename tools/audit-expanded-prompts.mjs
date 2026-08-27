import { readFile } from "node:fs/promises";
import {
  analyseJobQuestions,
  calculateReadiness,
  findServices,
  suggestedQuestionsFor,
} from "../public/core.js";

const catalog = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8"));
const fileArgument = process.argv.find((argument) => argument.startsWith("--file="));
const corpusFile = fileArgument?.slice("--file=".length) || "test/expanded-real-world-prompts.jsonl";
if (!/^test\/[a-z0-9._-]+\.jsonl$/i.test(corpusFile)) {
  throw new Error(`Corpus must be a JSONL file directly inside test/: ${corpusFile}`);
}
const source = await readFile(new URL(`../${corpusFile}`, import.meta.url), "utf8");
const cases = source
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line, index) => {
    try {
      return JSON.parse(line);
    } catch (error) {
      throw new Error(`Invalid JSON on ${corpusFile} line ${index + 1}: ${error.message}`);
    }
  });

const results = cases.map((example) => {
  const match = findServices(example.prompt, catalog.services);
  const selected = catalog.services.find(({ id }) => id === match.candidates[0]?.id);
  const questions = analyseJobQuestions(selected, example.prompt, {});
  const suggested = suggestedQuestionsFor(selected, example.prompt, {}, 3);
  const readiness = calculateReadiness({
    selectedService: selected,
    details: { description: example.prompt, answers: {} },
    postcodeCheck: {},
    permission: {},
  });
  return {
    category: example.category,
    sourceUrl: example.sourceUrl,
    prompt: example.prompt,
    expected: example.expectedAny,
    actual: match.candidates.map(({ id, label, score }) => ({ id, label, score })),
    topAccepted: example.expectedAny.includes(match.candidates[0]?.id),
    confident: Boolean(match.suggestedServiceId),
    descriptionReady: readiness.gates.find(({ id }) => id === "description")?.passed === true,
    allQuestionsOptional: questions.every(({ optional }) => optional),
    coveredQuestionIds: questions.filter(({ coveredInDescription }) => coveredInDescription).map(({ id }) => id),
    suggestedQuestions: suggested.map(({ id, label }) => ({ id, label })),
  };
});

const categorySummary = Object.values(results.reduce((summary, result) => {
  const row = summary[result.category] ||= { category: result.category, total: 0, accepted: 0, confident: 0 };
  row.total += 1;
  row.accepted += Number(result.topAccepted);
  row.confident += Number(result.confident);
  return summary;
}, {}));

const failures = results.filter(({ topAccepted, confident, descriptionReady, allQuestionsOptional }) => (
  !topAccepted || !confident || !descriptionReady || !allQuestionsOptional
));

const report = {
  generatedAt: new Date().toISOString(),
  total: results.length,
  categories: categorySummary.length,
  topAccepted: results.filter(({ topAccepted }) => topAccepted).length,
  confident: results.filter(({ confident }) => confident).length,
  descriptionReady: results.filter(({ descriptionReady }) => descriptionReady).length,
  optionalQuestionSets: results.filter(({ allQuestionsOptional }) => allQuestionsOptional).length,
  categorySummary,
  failures,
};

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ ...report, results }, null, 2));
} else {
  console.log(`${corpusFile}: ${report.total} scenarios across ${report.categories} categories`);
  console.log(`Accepted first route: ${report.topAccepted}/${report.total}`);
  console.log(`Confident progressive route: ${report.confident}/${report.total}`);
  console.log(`Description gate: ${report.descriptionReady}/${report.total}`);
  console.log(`Optional question sets: ${report.optionalQuestionSets}/${report.total}`);
  console.table(categorySummary);
  for (const failure of process.argv.includes("--summary") ? [] : failures) {
    console.log(`\n[${failure.category}] ${failure.prompt}`);
    console.log(`Expected: ${failure.expected.join(", ")}`);
    console.log(`Actual: ${failure.actual.map(({ id, score }) => `${id} (${score})`).join(", ")}`);
    console.log(`Confident: ${failure.confident}; descriptionReady: ${failure.descriptionReady}`);
    console.log(`Questions: ${failure.suggestedQuestions.map(({ id }) => id).join(", ") || "none"}`);
  }
}

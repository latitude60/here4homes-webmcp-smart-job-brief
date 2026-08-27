import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { permissionVersion, questionsFor } from "../public/core.js";
import { FALLBACK_OPTIONS, validateSubmission } from "../server/validation.mjs";

const services = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8")).services;
const service = services.find(({ id }) => id === "artificial-grass");

function validState() {
  return {
    selectedService: { id: service.id, url: "https://attacker.invalid/changed" },
    details: {
      description: "Replace our muddy and patchy back lawn with durable artificial grass suitable for our dog.",
      answers: Object.fromEntries(questionsFor(service).map(({ id }) => [id, "A detailed homeowner-provided answer"])),
      postcode: "sw1a1aa",
      startDate: FALLBACK_OPTIONS.startDates[0].value,
      budget: FALLBACK_OPTIONS.budgets[0].value,
    },
    postcodeCheck: { status: "local_demo_valid", proof: "valid-proof" },
    permission: { confirmed: true, version: permissionVersion },
  };
}

test("server reconstructs the canonical service and accepts a fully gated brief", () => {
  const result = validateSubmission({ state: validState() }, {
    services,
    options: FALLBACK_OPTIONS,
    verifyPostcodeProof: (proof, postcode) => ({ ok: proof === "valid-proof" && postcode === "SW1A 1AA", status: "local_demo_valid" }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.service.url, "https://here4homes.uk/trades/gardeners/artificial-grass/");
  assert.match(result.providerDescription, /WebMCP Challenge TEST/);
});

test("optional unanswered prompts are neither blocking nor copied into the provider brief", () => {
  const state = validState();
  state.details.answers = {};
  const result = validateSubmission({ state }, {
    services,
    options: FALLBACK_OPTIONS,
    verifyPostcodeProof: () => ({ ok: true, status: "local_demo_valid" }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.providerDescription.includes(questionsFor(service)[0].label), false);
});

test("a stale or postcode-mismatched proof cannot pass", () => {
  const result = validateSubmission({ state: validState() }, {
    services,
    options: FALLBACK_OPTIONS,
    verifyPostcodeProof: () => ({ ok: false }),
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /postcode again/i.test(error)));
});

test("server rejects two natural-language jobs even if the client selected one service", () => {
  const state = validState();
  state.selectedService = { id: "appliance-installation" };
  state.details.description = "Our washing machine will not drain and the overgrown boundary hedge needs cutting back and all the waste removed.";
  const result = validateSubmission({ state }, {
    services,
    options: FALLBACK_OPTIONS,
    verifyPostcodeProof: () => ({ ok: true, status: "local_demo_valid" }),
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /one job per brief/i.test(error)));
});

test("client-supplied service URLs and unknown options are rejected or ignored", () => {
  const state = validState();
  state.details.budget = "browser-invented-budget";
  const result = validateSubmission({ state }, {
    services,
    options: FALLBACK_OPTIONS,
    verifyPostcodeProof: () => ({ ok: true, status: "local_demo_valid" }),
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /budget/i.test(error)));
});

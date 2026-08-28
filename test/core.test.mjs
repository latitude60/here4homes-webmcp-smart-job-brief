import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  analyseJobQuestions,
  calculateReadiness,
  findServices,
  isUkPostcode,
  normalisePostcode,
  normaliseText,
  permissionVersion,
  questionsFor,
} from "../public/core.js";

const catalog = JSON.parse(await readFile(new URL("../public/data/services.json", import.meta.url), "utf8"));
const services = catalog.services;

test("generated catalogue contains all 222 unique public routes", () => {
  assert.equal(catalog.count, 222);
  assert.equal(new Set(services.map(({ id }) => id)).size, 222);
  assert.ok(services.every(({ url }) => url.startsWith("https://here4homes.uk/trades/")));
});

test("plain-language artificial lawn request routes to Artificial Grass", () => {
  const match = findServices("We want an artificial lawn laid in our muddy back garden", services);
  assert.equal(match.candidates[0].id, "artificial-grass");
  assert.equal(match.needsClarification, false);
  assert.match(match.candidates[0].url, /\/gardeners\/artificial-grass\/$/);
});

test("a skimming request routes to the exact plaster skimming page", () => {
  const match = findServices("Please skim the cracked walls and ceiling in our spare bedroom", services);
  assert.equal(match.candidates[0].id, "plaster-skimming");
  assert.equal(match.needsClarification, false);
});

test("generic plastering is not silently guessed", () => {
  const match = findServices("I need plastering", services);
  assert.equal(match.needsClarification, true);
  assert.ok(match.candidates.some(({ id }) => id === "plaster-skimming"));
  assert.match(match.clarification, /several different jobs/i);
});

test("a leaking kitchen tap routes to plumbing repair rather than the broad kitchen page", () => {
  const match = findServices("The kitchen tap keeps leaking and needs repairing", services);
  assert.equal(match.candidates[0].id, "plumbing-repair-and-maintenance");
});

test("two distinct jobs are surfaced instead of merged into one quote", () => {
  const match = findServices("Lay an artificial lawn plus skim our bedroom ceiling", services);
  assert.ok(match.multiJobMatches.length >= 2);
  assert.ok(match.multiJobMatches.some(({ id }) => id === "artificial-grass"));
  assert.ok(match.multiJobMatches.some(({ id }) => id === "plaster-skimming"));
  assert.equal(match.needsClarification, true);
  assert.equal(match.suggestedServiceId, null);
});

test("UK postcode formatting and validation match the production rules", () => {
  assert.equal(normalisePostcode("sw1a1aa"), "SW1A 1AA");
  assert.equal(isUkPostcode("SW1A 1AA"), true);
  assert.equal(isUkPostcode("12345"), false);
});

test("a clear description can satisfy the brief without forcing optional answers", () => {
  const service = services.find(({ id }) => id === "artificial-grass");
  const state = {
    selectedService: service,
    details: {
      description: "Replace our patchy and muddy back lawn with durable artificial grass that drains well and is suitable for our dog to use throughout the year.",
      answers: {},
      postcode: "SW1A 1AA",
      startDate: "flexible",
      budget: "not-sure",
    },
    postcodeCheck: { status: "local_demo_valid", proof: "signed-proof" },
    permission: { confirmed: false, version: "" },
  };
  const before = calculateReadiness(state);
  assert.equal(before.ready, false);
  assert.deepEqual(before.missing.map(({ id }) => id), ["permission"]);
  assert.equal(before.gates.some(({ id }) => id === "questions"), false);
  state.permission = { confirmed: true, version: permissionVersion };
  assert.equal(calculateReadiness(state).ready, true);
});

test("a detailed brief containing two independently requested jobs fails the one-job gate", () => {
  const service = services.find(({ id }) => id === "appliance-installation");
  const description = "Repair the washing machine because it will not spin with clothes inside; also reduce and reshape the overgrown boundary hedge and remove the cuttings.";
  const match = findServices(description, services);
  const readiness = calculateReadiness({
    selectedService: service,
    details: { description, answers: {}, postcode: "SW1A 1AA", startDate: "flexible", budget: "not-sure" },
    postcodeCheck: { status: "local_demo_valid", proof: "signed-proof" },
    permission: { confirmed: true, version: permissionVersion },
  });
  assert.equal(match.multipleJobs, true);
  assert.equal(match.clarificationReason, "multiple_jobs");
  assert.equal(readiness.gates.find(({ id }) => id === "one_job").passed, false);
  assert.equal(readiness.ready, false);
});

test("two unrelated fault clauses joined by a plain and fail the one-job gate", () => {
  const description = "Our washing machine will not drain and the overgrown boundary hedge needs cutting back and all the waste removed.";
  const match = findServices(description, services);
  assert.equal(match.multipleJobs, true);
  assert.equal(match.clarificationReason, "multiple_jobs");
  assert.ok(match.multiJobMatches.some(({ id }) => id === "appliance-installation"));
  assert.ok(match.multiJobMatches.some(({ id }) => ["garden-maintenance", "gardener", "garden-clearance"].includes(id)));

  const readiness = calculateReadiness({
    selectedService: services.find(({ id }) => id === "appliance-installation"),
    details: { description, answers: {}, postcode: "SW1A 1AA", startDate: "flexible", budget: "not-sure" },
    postcodeCheck: { status: "local_demo_valid", proof: "signed-proof" },
    permission: { confirmed: true, version: permissionVersion },
  }, services);
  assert.equal(readiness.gates.find(({ id }) => id === "one_job").passed, false);
  assert.equal(readiness.ready, false);
});

test("an explicit and separately separator exposes two independent jobs", () => {
  const description = "Repair our washing machine because it will not drain and separately cut back the overgrown front hedge.";
  const match = findServices(description, services);
  assert.equal(match.multipleJobs, true);
  assert.equal(match.clarificationReason, "multiple_jobs");
  assert.ok(match.multiJobMatches.some(({ id }) => id === "appliance-installation"));
  assert.ok(match.multiJobMatches.some(({ id }) => ["garden-maintenance", "gardener", "garden-clearance"].includes(id)));
});

test("related roof repairs joined by a plain and remain one job", () => {
  const result = findServices("Our roof is leaking and the lead flashing around the same chimney needs replacing.", services);
  assert.equal(result.multipleJobs, false);
  assert.deepEqual(result.multiJobMatches, []);
});

test("a compound list of components for one plumbing job passes the one-job gate", () => {
  const service = services.find(({ id }) => id === "plumbing-repair-and-maintenance");
  const readiness = calculateReadiness({
    selectedService: service,
    details: {
      description: "Replace both bath taps plus the waste, overflow and trap beneath the same bath, checking all the new plumbing for leaks.",
      answers: {}, postcode: "SW1A 1AA", startDate: "flexible", budget: "not-sure",
    },
    postcodeCheck: { status: "local_demo_valid", proof: "signed-proof" },
    permission: { confirmed: true, version: permissionVersion },
  });
  assert.equal(readiness.gates.find(({ id }) => id === "one_job").passed, true);
});

test("a previously selected service cannot make advice or unresolved uncertainty submission-ready", () => {
  const service = services.find(({ id }) => id === "internal-painting-and-decorating");
  const descriptions = [
    "What kind of paint should I buy myself for these previously varnished walls, and which primer would give the smoothest DIY finish?",
    "A long crack crosses the wall beside our window, but we cannot tell whether the plaster, outside render, window frame or structure has failed.",
  ];
  for (const description of descriptions) {
    const readiness = calculateReadiness({
      selectedService: service,
      details: { description, answers: {}, postcode: "SW1A 1AA", startDate: "flexible", budget: "not-sure" },
      postcodeCheck: { status: "local_demo_valid", proof: "signed-proof" },
      permission: { confirmed: true, version: permissionVersion },
    });
    assert.equal(readiness.gates.find(({ id }) => id === "description").passed, false);
    assert.equal(readiness.ready, false);
  }
});

test("a detailed gate request gets fencing prompts and recognises facts already supplied", () => {
  const service = services.find(({ id }) => id === "fencing-and-gates");
  const description = "We need two timber side gates replaced, one on each side of the house. Remove the old gates, move the openings slightly and make good beside the low wall.";
  const analysis = analyseJobQuestions(service, description, {});
  assert.equal(questionsFor(service).some(({ label }) => /garden work|garden or work area|current condition/i.test(label)), false);
  assert.equal(analysis.find(({ id }) => id === "material").coveredInDescription, true);
  assert.equal(analysis.find(({ id }) => id === "existing").coveredInDescription, true);
  assert.equal(analysis.find(({ id }) => id === "access").coveredInDescription, true);
  assert.equal(analysis.find(({ id }) => id === "dimensions").resolved, false);
});

test("loose concrete front steps route to Step Installation", () => {
  const request = "We have these steps at the front of our house and they are kind of really heavy concrete slabs on concrete edges, but the middle is kind of empty, although there's maybe some earth piled up in there. Anyway, these slabs overhang the edge of the step each time and they're always coming loose. The mortar comes out from in between each one and they're really quite dangerous sometimes. So I either want somebody to repair them or maybe just completely replace them.";
  const result = findServices(request, catalog.services);
  assert.equal(result.candidates[0].id, "step-installation");
  assert.equal(result.suggestedServiceId, "step-installation");
  assert.ok(result.candidates.every(({ id }) => ["step-installation", "paving", "bricklayer", "builder"].includes(id)));
});

test("steps mentioned only as an access issue do not override the requested trade", () => {
  const request = "Replace our patchy back lawn with artificial grass. The garden is reached down three outdoor steps through a narrow side gate.";
  const result = findServices(request, catalog.services);
  assert.equal(result.candidates[0].id, "artificial-grass");
  assert.equal(result.suggestedServiceId, "artificial-grass");
});

test("a room name does not receive duplicate label and id credit", () => {
  const request = "Lay click LVT flooring through our kitchen around the fitted cabinets, preparing the base and trimming neatly beneath the plinths.";
  const result = findServices(request, catalog.services);
  assert.notEqual(result.candidates[0].id, "kitchen");
});

test("contact details hidden in the brief fail the clarity gate", () => {
  const service = services.find(({ id }) => id === "artificial-grass");
  const answers = Object.fromEntries(questionsFor(service).map(({ id }) => [id, "A sufficiently detailed answer"]));
  const readiness = calculateReadiness({
    selectedService: service,
    details: {
      description: "Please call me on 07123456789 about replacing the muddy lawn with artificial grass.",
      answers,
      postcode: "SW1A 1AA",
      startDate: "flexible",
      budget: "not-sure",
    },
    postcodeCheck: { status: "local_demo_valid", proof: "signed-proof" },
    permission: { confirmed: true, version: permissionVersion },
  });
  assert.equal(readiness.gates.find(({ id }) => id === "description").passed, false);
});

test("common informal British wording is normalised before matching", () => {
  assert.equal(
    normaliseText("loo wont stop fillin; PVC cill is busted and wonky"),
    "toilet will not stop filling upvc sill is broken and misaligned",
  );
});

test("explicit uncertainty produces choices instead of an autonomous route", () => {
  const result = findServices("A crack is above the window and we cannot tell whether it is plaster, outside render, the window or something structural.", services);
  assert.equal(result.needsClarification, true);
  assert.equal(result.suggestedServiceId, null);
  assert.ok(result.candidates.some(({ id }) => id === "internal-rendering"));
  assert.ok(result.candidates.some(({ id }) => id === "windows-conservatories"));
});

test("explicit alternatives around a wet window are reflected in the choices", () => {
  const result = findServices("A wet cracked patch has appeared around one bedroom window, but we cannot tell whether the source is the frame, outside render, roof water or internal plaster.", services);
  assert.deepEqual(
    result.candidates.map(({ id }) => id),
    ["windows-conservatories", "external-rendering", "roofer", "internal-rendering"],
  );
  assert.equal(result.needsClarification, true);
  assert.equal(result.suggestedServiceId, null);
});

test("uncertain cracked floors offer surface, screed, foundation and damp routes", () => {
  const result = findServices("The concrete floor near our extension has cracked and dipped, and we are unsure whether the issue is settlement, a failed screed, damp or the foundation below.", services);
  assert.deepEqual(
    result.candidates.map(({ id }) => id),
    ["flooring", "screeding", "underpinning-and-foundation", "damp-proofing"],
  );
  assert.equal(result.needsClarification, true);
  assert.equal(result.suggestedServiceId, null);
});

test("consumer advice and payment questions are not treated as quote requests", () => {
  const result = findServices("Is it fair for a roofer to demand a 40 percent deposit, and what should my contract say?", services);
  assert.equal(result.needsClarification, true);
  assert.equal(result.suggestedServiceId, null);
  assert.deepEqual(result.candidates, []);
});

test("two confidently described unrelated jobs remain separate", () => {
  const result = findServices("Repair the chimney flashing leak and also replace the broken hinges on two fitted kitchen cupboard doors.", services);
  assert.ok(result.multiJobMatches.some(({ id }) => id === "leadwork"));
  assert.ok(result.multiJobMatches.some(({ id }) => id === "bespoke-kitchen-furniture"));
  assert.equal(result.needsClarification, true);
  assert.equal(result.suggestedServiceId, null);
});

test("separate fault clauses count as multiple jobs even without imperative verbs", () => {
  const result = findServices("The kitchen tap is leaking under the sink and also three timber fence panels at the back of the garden need replacing after the wind.", services);
  assert.ok(result.multiJobMatches.some(({ id }) => ["bathroom-kitchen-and-wc-plumbing", "plumbing-repair-and-maintenance", "plumber"].includes(id)));
  assert.ok(result.multiJobMatches.some(({ id }) => id === "fencing-and-gates"));
  assert.equal(result.needsClarification, true);
  assert.equal(result.suggestedServiceId, null);
});

test("related decorating components after plus remain one job", () => {
  const result = findServices("Prepare and repaint the lounge walls plus its skirting boards, window frame and two internal doors in coordinating finishes.", services);
  assert.equal(result.candidates[0].id, "internal-painting-and-decorating");
  assert.equal(result.suggestedServiceId, "internal-painting-and-decorating");
  assert.deepEqual(result.multiJobMatches, []);
});

test("DIY material questions do not autonomously select a trade", () => {
  const result = findServices("What sort of paint should I use myself on a previously varnished interior windowsill, and do I need an oil-based primer before the topcoat?", services);
  assert.equal(result.needsClarification, true);
  assert.equal(result.suggestedServiceId, null);
  assert.deepEqual(result.candidates, []);
});

test("independent reprogramming and relaying verbs expose two jobs", () => {
  const result = findServices("Reprogram our Pyronix house alarm after its engineer code was lost; also lift and relay the sunken sandstone patio beside the rear lawn.", services);
  assert.ok(result.multiJobMatches.some(({ id }) => ["burglar-security-and-intruder-alarm", "security"].includes(id)));
  assert.ok(result.multiJobMatches.some(({ id }) => ["paving", "hard-landscaping"].includes(id)));
  assert.equal(result.needsClarification, true);
  assert.equal(result.suggestedServiceId, null);
});

test("state clauses needing reprogramming and relaying expose two jobs", () => {
  const result = findServices("The house alarm has lost its installer settings and needs reprogramming; also the rear patio has sunk and needs relaying on a sound base.", services);
  assert.ok(result.multiJobMatches.some(({ id }) => ["burglar-security-and-intruder-alarm", "security"].includes(id)));
  assert.ok(result.multiJobMatches.some(({ id }) => ["paving", "hard-landscaping"].includes(id)));
  assert.equal(result.needsClarification, true);
  assert.equal(result.suggestedServiceId, null);
});

test("a carport and its roof, posts, flashing and gutter remain one structure", () => {
  const result = findServices("Restore the timber carport plus its translucent roof sheets, supporting posts, wall flashing and rainwater gutter as one structure.", services);
  assert.equal(result.candidates[0].id, "garage-and-outbuilding-construction");
  assert.equal(result.suggestedServiceId, "garage-and-outbuilding-construction");
  assert.deepEqual(result.multiJobMatches, []);
});

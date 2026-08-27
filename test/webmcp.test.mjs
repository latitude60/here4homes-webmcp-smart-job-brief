import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { installWebMCP } from "../public/webmcp.js";

function harness() {
  const active = new Map();
  const modelContext = {
    async registerTool(definition, { signal }) {
      active.set(definition.name, definition);
      signal.addEventListener("abort", () => active.delete(definition.name), { once: true });
    },
  };
  const listeners = new Set();
  const state = {
    stage: "describe", candidates: [], selectedService: null,
    details: { description: "", postcode: "", startDate: "", budget: "", answers: {} },
    postcodeCheck: { status: "unchecked", proof: "" }, permission: { confirmed: false, version: "" }, submission: null,
    routeDecision: { needsClarification: true, reason: "weak", multipleJobs: false },
  };
  const choices = [];
  const controller = {
    getState: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setWebMcpStatus() {},
    findServices() { return { candidates: [], needsClarification: true, clarificationReason: "weak", multiJobMatches: [], multipleJobs: false, workSegments: [] }; },
    searchServices() { return { candidates: [{ id: "garden-maintenance", label: "Garden Maintainers" }] }; },
    chooseService(...args) { choices.push(args); }, updateDetails() {}, getVisibleQuestions: () => [], getChoiceOptions: () => ({ budgets: [], start_dates: [] }),
    checkPostcode: async () => ({}), setPermission() {}, submitTest: async () => ({}),
  };
  return { active, modelContext, state, controller, choices, notify: () => listeners.forEach((fn) => fn(state)) };
}

test("WebMCP tools are progressively discoverable by journey stage", async () => {
  const h = harness();
  const installed = await installWebMCP({ documentRef: { modelContext: h.modelContext }, controller: h.controller });
  assert.deepEqual([...h.active.keys()], ["find_home_service", "search_home_service_catalog"]);

  h.state.candidates = [{ id: "artificial-grass" }];
  h.notify();
  await delay(90);
  assert.ok(h.active.has("find_home_service"));
  assert.ok(h.active.has("choose_home_service"));
  assert.equal(h.active.has("submit_test_quote"), false);
  installed.destroy();
});

test("WebMCP can recover a clear single job through a semantic catalogue search", async () => {
  const h = harness();
  h.state.details.description = "trim and reshape our overgrown boundary hedge";
  h.state.candidates = [{ id: "fencing-and-gates" }];
  h.state.routeDecision = { needsClarification: false, reason: null, multipleJobs: false };
  const installed = await installWebMCP({ documentRef: { modelContext: h.modelContext }, controller: h.controller });

  const searchResult = await h.active.get("search_home_service_catalog").execute({ service_query: "garden hedge maintenance" });
  assert.equal(searchResult.selection_allowed, true);
  assert.equal(searchResult.candidates[0].id, "garden-maintenance");

  await h.active.get("choose_home_service").execute({
    service_id: "garden-maintenance",
    selection_reason: "The requested outcome is hedge maintenance, not a new boundary fence.",
  });
  assert.equal(h.choices[0][0], "garden-maintenance");
  assert.equal(h.choices[0][2].allowCatalog, true);
  assert.match(h.choices[0][2].selectionReason, /hedge maintenance/i);
  installed.destroy();
});

test("WebMCP cannot use semantic search to override explicit uncertainty", async () => {
  const h = harness();
  h.state.details.description = "We cannot tell whether the roof or conservatory glazing leaks.";
  h.state.candidates = [{ id: "roofer" }];
  h.state.routeDecision = { needsClarification: true, reason: "explicit_ambiguity", multipleJobs: false };
  const installed = await installWebMCP({ documentRef: { modelContext: h.modelContext }, controller: h.controller });
  const searched = await h.active.get("search_home_service_catalog").execute({ service_query: "conservatory roof leak" });
  assert.equal(searched.selection_allowed, false);
  await assert.rejects(
    h.active.get("choose_home_service").execute({ service_id: "roofer", selection_reason: "Roof repair looks plausible." }),
    /must be clarified/i,
  );
  installed.destroy();
});

test("WebMCP is optional and the human interface can remain usable", async () => {
  const h = harness();
  const installed = await installWebMCP({ documentRef: {}, controller: h.controller });
  assert.equal(installed.available, false);
});

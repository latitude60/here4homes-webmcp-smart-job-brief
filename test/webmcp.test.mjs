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
  };
  const controller = {
    getState: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setWebMcpStatus() {},
    findServices() { return { candidates: [], needsClarification: true, multiJobMatches: [] }; },
    chooseService() {}, updateDetails() {}, getVisibleQuestions: () => [], getChoiceOptions: () => ({ budgets: [], start_dates: [] }),
    checkPostcode: async () => ({}), setPermission() {}, submitTest: async () => ({}),
  };
  return { active, modelContext, state, controller, notify: () => listeners.forEach((fn) => fn(state)) };
}

test("WebMCP tools are progressively discoverable by journey stage", async () => {
  const h = harness();
  const installed = await installWebMCP({ documentRef: { modelContext: h.modelContext }, controller: h.controller });
  assert.deepEqual([...h.active.keys()], ["find_home_service"]);

  h.state.candidates = [{ id: "artificial-grass" }];
  h.notify();
  await delay(90);
  assert.ok(h.active.has("find_home_service"));
  assert.ok(h.active.has("choose_home_service"));
  assert.equal(h.active.has("submit_test_quote"), false);
  installed.destroy();
});

test("WebMCP is optional and the human interface can remain usable", async () => {
  const h = harness();
  const installed = await installWebMCP({ documentRef: {}, controller: h.controller });
  assert.equal(installed.available, false);
});

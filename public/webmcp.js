import { calculateReadiness, permissionVersion } from "./core.js?v=20260828a";

const objectSchema = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

const answerSchema = {
  type: "array",
  maxItems: 8,
  items: objectSchema({
    question_id: { type: "string", minLength: 1, maxLength: 60 },
    answer: { type: "string", minLength: 1, maxLength: 600 },
  }, ["question_id", "answer"]),
};

function result(state, extra = {}) {
  const readiness = calculateReadiness(state);
  return {
    ok: true,
    stage: state.stage,
    selected_service: state.selectedService
      ? { id: state.selectedService.id, label: state.selectedService.label, page_url: state.selectedService.url }
      : null,
    readiness,
    ...extra,
  };
}

function tool(name, description, inputSchema, execute, annotations = {}) {
  return { name, description, inputSchema, annotations, execute };
}

export async function installWebMCP({ documentRef = document, controller }) {
  const modelContext = documentRef.modelContext;
  if (typeof modelContext?.registerTool !== "function") {
    controller.setWebMcpStatus("unavailable");
    return { available: false, refresh: async () => {}, destroy: () => {} };
  }

  let lifecycle = null;
  let refreshQueued = false;
  let refreshTimer = null;
  let offeredServiceIds = new Set();
  let offeredForDescription = "";

  const refresh = async () => {
    if (refreshQueued) return;
    refreshQueued = true;
    await Promise.resolve();
    refreshQueued = false;
    lifecycle?.abort();
    lifecycle = new AbortController();
    const { signal } = lifecycle;
    const state = controller.getState();
    const readiness = calculateReadiness(state);
    const tools = [];

    tools.push(tool(
      "find_home_service",
      "Match a homeowner's plain-language request to the most relevant published Here4Homes service pages. Use this before choosing a page. If the result says clarification is needed, show the choices rather than guessing.",
      objectSchema({ request: { type: "string", minLength: 3, maxLength: 1200 } }, ["request"]),
      async ({ request }) => {
        const match = controller.findServices(request, "provided");
        return result(controller.getState(), {
          query: request,
          candidates: match.candidates,
          needs_clarification: match.needsClarification,
          clarification_reason: match.clarificationReason,
          clarification: match.clarification,
          possible_multiple_jobs: match.multiJobMatches,
          multiple_jobs_detected: match.multipleJobs,
          work_segments: match.workSegments,
        });
      },
      { readOnlyHint: false },
    ));

    tools.push(tool(
      "search_home_service_catalog",
      "Search all published Here4Homes service pages using a concise trade or outcome phrase that you derive from the homeowner's unchanged description. Use this as a semantic second pass when the first match is weak or close. Do not use it to override an advice-only request, explicit uncertainty, a generic unresolved request or multiple jobs.",
      objectSchema({ service_query: { type: "string", minLength: 3, maxLength: 180 } }, ["service_query"]),
      async ({ service_query }) => {
        const current = controller.getState();
        const description = String(current.details?.description || "").trim();
        if (!description) throw new Error("Use find_home_service with the homeowner's wording first.");
        const match = controller.searchServices(service_query);
        offeredServiceIds = new Set(match.candidates.map(({ id }) => id));
        offeredForDescription = description;
        const blockedReasons = new Set(["advice", "explicit_ambiguity", "generic", "multiple_jobs"]);
        const blocker = blockedReasons.has(current.routeDecision?.reason) ? current.routeDecision.reason : null;
        return result(current, {
          original_request: description,
          service_query,
          candidates: match.candidates,
          selection_allowed: !blocker,
          selection_blocker: blocker,
        });
      },
      { readOnlyHint: true },
    ));

    if (state.candidates.length > 0) {
      tools.push(tool(
        "choose_home_service",
        "Choose one service returned by either find_home_service or the latest search_home_service_catalog call. This changes the visible shared brief and reveals only optional details not already covered. Never choose through an unresolved generic request, explicit uncertainty, advice-only intent or multiple jobs.",
        objectSchema({
          service_id: { type: "string", minLength: 1, maxLength: 120 },
          selection_reason: { type: "string", minLength: 8, maxLength: 240 },
        }, ["service_id", "selection_reason"]),
        async ({ service_id, selection_reason }) => {
          const current = controller.getState();
          const blockedReasons = new Set(["advice", "explicit_ambiguity", "generic", "multiple_jobs"]);
          if (blockedReasons.has(current.routeDecision?.reason)) {
            throw new Error("The original request must be clarified or separated before a service can be chosen.");
          }
          const fromCurrent = current.candidates.some(({ id }) => id === service_id);
          const fromSearch = offeredForDescription === String(current.details?.description || "").trim()
            && offeredServiceIds.has(service_id);
          if (!fromCurrent && !fromSearch) throw new Error("Choose only a service returned by the current match or latest catalogue search.");
          controller.chooseService(service_id, "inferred", { allowCatalog: fromSearch, selectionReason: selection_reason });
          return result(controller.getState(), {
            selection_reason,
            selection_source: fromSearch ? "semantic_catalog_search" : "initial_match",
            questions: controller.getVisibleQuestions(),
            choice_options: controller.getChoiceOptions(),
          });
        },
      ));
    }

    if (state.selectedService) {
      const detailProperties = {
        description: { type: "string", minLength: 10, maxLength: 1200 },
        postcode: { type: "string", minLength: 5, maxLength: 10 },
        start_date: { type: "string", minLength: 1, maxLength: 80 },
        budget: { type: "string", minLength: 1, maxLength: 80 },
        answers: answerSchema,
      };
      tools.push(tool(
        "draft_home_job",
        "Create the first visible draft for the selected service using facts the homeowner actually supplied. Do not invent measurements, access, condition, timing, budget or postcode. Omit unknown fields and report what remains missing.",
        objectSchema(detailProperties, ["description"]),
        async (input) => {
          controller.updateDetails(input, "provided");
          return result(controller.getState(), { questions: controller.getVisibleQuestions() });
        },
      ));
      tools.push(tool(
        "update_home_job_details",
        "Update the visible shared job brief with new homeowner-provided facts. Supply only fields being changed. Never place contact details in the description or answers.",
        objectSchema(detailProperties),
        async (input) => {
          controller.updateDetails(input, "provided");
          return result(controller.getState());
        },
      ));
      tools.push(tool(
        "check_quote_readiness",
        "Read the current visible brief and return every passed or missing gate. This does not submit anything.",
        objectSchema({}),
        async () => result(controller.getState()),
        { readOnlyHint: true },
      ));
      if (state.details?.postcode) {
        tools.push(tool(
          "check_home_postcode",
          "Check the full UK postcode already visible in the shared brief. This performs only a postcode availability check and does not create or submit a quote.",
          objectSchema({}),
          async () => {
            const postcodeCheck = await controller.checkPostcode();
            return result(controller.getState(), { postcode_check: postcodeCheck });
          },
        ));
      }
    }

    const nonPermissionGatesPass = readiness.gates
      .filter(({ id }) => id !== "permission")
      .every(({ passed }) => passed);
    if (state.selectedService && nonPermissionGatesPass) {
      tools.push(tool(
        "record_quote_permission",
        "Record the homeowner's explicit permission for this competition test. Call only after the user clearly agrees that their postcode and project details may be validated in MyJobQuote test mode. This never grants permission for a live lead or tradesperson contact.",
        objectSchema({ confirmed: { type: "boolean", const: true } }, ["confirmed"]),
        async ({ confirmed }) => {
          if (confirmed !== true) throw new Error("Explicit confirmation is required.");
          controller.setPermission(true, "provided", permissionVersion);
          return result(controller.getState(), { permission_scope: "provider test validation only; no tradespeople contacted" });
        },
      ));
    }

    if (readiness.ready && !state.submission?.accepted) {
      tools.push(tool(
        "submit_test_quote",
        "Submit the already visible, reviewed brief for TEST validation only. This tool accepts no quote fields, cannot create a live lead, cannot contact tradespeople and cannot write conversion tracking. The server rechecks every gate.",
        objectSchema({}),
        async () => {
          const receipt = await controller.submitTest();
          return result(controller.getState(), { receipt });
        },
      ));
    }

    try {
      await Promise.all(tools.map((definition) => modelContext.registerTool(definition, { signal })));
      controller.setWebMcpStatus("active", tools.map(({ name }) => name));
    } catch (error) {
      if (error?.name !== "AbortError") {
        controller.setWebMcpStatus("error", [], String(error?.message || error));
      }
    }
  };

  const scheduleRefresh = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => refresh(), 60);
  };
  const unsubscribe = controller.subscribe(scheduleRefresh);
  await refresh();
  return {
    available: true,
    refresh,
    destroy: () => {
      unsubscribe();
      clearTimeout(refreshTimer);
      lifecycle?.abort();
    },
  };
}

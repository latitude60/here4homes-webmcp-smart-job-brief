import { calculateReadiness, permissionVersion } from "./core.js?v=20260827i";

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
          clarification: match.clarification,
          possible_multiple_jobs: match.multiJobMatches,
        });
      },
      { readOnlyHint: false },
    ));

    if (state.candidates.length > 0) {
      tools.push(tool(
        "choose_home_service",
        "Choose one service only from the current candidate IDs. This changes the visible shared brief and reveals only optional details that are not already covered. Do not choose when the user has not resolved an ambiguity.",
        objectSchema({ service_id: { type: "string", minLength: 1, maxLength: 120 } }, ["service_id"]),
        async ({ service_id }) => {
          controller.chooseService(service_id, "inferred");
          return result(controller.getState(), { questions: controller.getVisibleQuestions(), choice_options: controller.getChoiceOptions() });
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

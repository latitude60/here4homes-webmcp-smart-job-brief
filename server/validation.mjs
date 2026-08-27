import {
  calculateReadiness,
  containsContactDetails,
  isUkPostcode,
  normalisePostcode,
  permissionVersion,
  questionsFor,
} from "../public/core.js";

export const FALLBACK_OPTIONS = {
  budgets: [
    { value: "not-sure", label: "Not sure yet" },
    { value: "under-500", label: "Under £500" },
    { value: "500-1000", label: "£500–£1,000" },
    { value: "1000-2500", label: "£1,000–£2,500" },
    { value: "2500-5000", label: "£2,500–£5,000" },
    { value: "5000-plus", label: "£5,000 or more" }
  ],
  startDates: [
    { value: "as-soon-as-possible", label: "As soon as possible" },
    { value: "within-2-weeks", label: "Within 2 weeks" },
    { value: "within-1-month", label: "Within a month" },
    { value: "within-3-months", label: "Within 3 months" },
    { value: "flexible", label: "I’m flexible" }
  ],
};

function answerMap(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const output = {};
  for (const [key, value] of Object.entries(input)) {
    if (/^[a-z][a-z0-9_-]{0,59}$/.test(key) && typeof value === "string") output[key] = value.trim().slice(0, 600);
  }
  return output;
}

function choice(value, options) {
  return options.find((option) => option.value === value) || null;
}

export function composeProviderDescription(service, description, answers) {
  const questions = questionsFor(service);
  const lines = [
    "[WebMCP Challenge TEST — do not fulfil or contact tradespeople]",
    String(description || "").trim(),
    ...questions.flatMap((item) => {
      const answer = String(answers[item.id] || "").trim();
      return answer ? [`${item.label} ${answer}`] : [];
    }),
  ];
  return lines.filter(Boolean).join("\n");
}

export function validateSubmission(input, { services, options, verifyPostcodeProof }) {
  const errors = [];
  const state = input?.state;
  if (!state || typeof state !== "object" || Array.isArray(state)) return { ok: false, errors: ["The shared brief is missing."] };

  const serviceId = typeof state.selectedService?.id === "string" ? state.selectedService.id : "";
  const service = services.find(({ id }) => id === serviceId);
  if (!service) errors.push("Choose a valid Here4Homes service.");

  const description = typeof state.details?.description === "string" ? state.details.description.trim() : "";
  const answers = answerMap(state.details?.answers);
  const postcode = normalisePostcode(state.details?.postcode || "");
  const budget = choice(state.details?.budget, options.budgets);
  const startDate = choice(state.details?.startDate, options.startDates);

  if (!isUkPostcode(postcode)) errors.push("Enter a full UK postcode.");
  const proofResult = verifyPostcodeProof(state.postcodeCheck?.proof, postcode);
  if (!proofResult.ok) errors.push("Check this postcode again before submitting.");
  if (!budget) errors.push("Choose a valid budget option.");
  if (!startDate) errors.push("Choose a valid start time.");
  if (state.permission?.confirmed !== true || state.permission?.version !== permissionVersion) {
    errors.push("Explicit test permission is required.");
  }

  const serverState = {
    ...state,
    selectedService: service || null,
    details: { description, answers, postcode, budget: budget?.value || "", startDate: startDate?.value || "" },
    postcodeCheck: proofResult.ok ? { status: proofResult.status, proof: state.postcodeCheck.proof } : { status: "unchecked", proof: "" },
    permission: { confirmed: state.permission?.confirmed === true, version: state.permission?.version || "" },
  };
  const readiness = calculateReadiness(serverState, services);
  if (!readiness.ready) errors.push(...readiness.missing.map(({ label }) => `${label} is incomplete.`));

  const providerDescription = service ? composeProviderDescription(service, description, answers) : "";
  if (providerDescription.length > 2000) errors.push("The combined job brief must be 2,000 characters or fewer.");
  if (containsContactDetails(providerDescription)) errors.push("Remove contact details and links from the job brief.");

  if (errors.length) return { ok: false, errors: [...new Set(errors)], readiness };
  return {
    ok: true,
    service,
    postcode,
    providerDescription,
    budget,
    startDate,
    readiness,
  };
}

const STOP_WORDS = new Set([
  "a", "about", "an", "and", "at", "be", "can", "do", "for", "from",
  "get", "have", "help", "home", "house", "i", "in", "is", "it", "job",
  "like", "me", "my", "need", "of", "on", "or", "please", "quote", "some",
  "someone", "that", "the", "this", "to", "want", "we", "with", "work",
]);

const GENERIC_AMBIGUITIES = new Map([
  ["plaster", ["plaster-skimming", "external-rendering", "internal-rendering", "decorative-cornicing-and-plasterwork"]],
  ["plastering", ["plaster-skimming", "external-rendering", "internal-rendering", "decorative-cornicing-and-plasterwork"]],
  ["render", ["external-rendering", "internal-rendering"]],
  ["rendering", ["external-rendering", "internal-rendering"]],
  ["garden", ["garden-maintenance", "garden-design", "landscaping", "artificial-grass"]],
  ["cleaner", ["domestic-cleaning", "commercial-cleaning", "carpet-cleaning"]],
  ["cleaning", ["domestic-cleaning", "commercial-cleaning", "carpet-cleaning"]],
  ["floor", ["carpet-fitting", "laminate-flooring", "solid-wood-flooring", "floor-tiling"]],
  ["roof", ["roof-repair", "new-roof", "flat-roofing"]],
]);

const TAXONOMY_QUESTIONS = {
  gardeners: [
    question("scope", "What garden work should be included?", "List the tasks, such as mowing, pruning, weeding or waste removal", 8),
    question("size", "Roughly how large is the garden or work area?", "For example, small rear garden or about 10m x 6m", 4),
    question("condition", "What is its current condition?", "For example, overgrown for one season", 5),
    question("access", "Is there anything useful to know about access?", "For example, side gate, steps, parking or no known issues", 4),
  ],
  "plasterers-and-renderers": [
    question("surfaces", "Which rooms, walls or ceilings are involved?", "Describe the surfaces and approximate extent", 8),
    question("condition", "What is their current condition?", "Mention cracks, loose plaster, artex, damp or sound surfaces", 8),
    question("dimensions", "What are the approximate dimensions?", "A rough room size or square-metre estimate is fine", 4),
    question("finish", "What result do you want?", "For example, smooth and ready for painting", 5),
  ],
  plumbers: [
    question("problem", "What is happening, and where?", "Describe the fault, fitting or installation and its location", 8),
    question("urgency", "Is the water isolated and is anything actively leaking?", "For example, slow drip; stopcock accessible", 5),
    question("access", "Is the pipework or fitting easy to reach?", "Mention boxed-in pipework, flooring or access panels", 4),
  ],
  electricians: [
    question("scope", "What electrical work is required?", "Include the number and type of fittings, circuits or rooms", 8),
    question("symptoms", "Are there faults, warning signs or loss of power?", "Say what happens and when, or write ‘not a fault’", 5),
    question("property", "What type and approximate age is the property?", "For example, 1930s three-bedroom semi", 5),
  ],
  builders: [
    question("scope", "What should the finished project include?", "Describe the rooms, structure and intended result", 10),
    question("dimensions", "What are the approximate dimensions?", "A rough measurement is useful", 4),
    question("permissions", "Are drawings or permissions already in place?", "For example, not yet, drawings complete, or planning approved", 4),
    question("access", "Are there access or occupation constraints?", "Mention parking, shared access, children, pets or living on site", 4),
  ],
};

const DEFAULT_QUESTIONS = [
  question("scope", "What exactly should be done?", "Describe the work and the result you want", 10),
  question("size", "What size, quantity or area is involved?", "A rough estimate is fine", 4),
  question("condition", "What is the current condition?", "Mention damage, materials or anything already tried", 6),
  question("access", "Is there anything useful to know about access?", "Mention parking, stairs, gates or write ‘no known issues’", 4),
];

const UK_POSTCODE = /^(GIR 0AA|(?:[A-PR-UWYZ][0-9][0-9A-HJKPSTUW]?|[A-PR-UWYZ][A-HK-Y][0-9][0-9ABEHMNPRVWXY]?) [0-9][ABD-HJLNP-UW-Z]{2})$/;
const CONTACT_IN_TEXT = /[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}|(?:https?:\/\/|www\.)\S+|(?:\+?44|0)(?:[\s().-]*\d){9,10}/i;

function question(id, label, placeholder, minimum) {
  return { id, label, placeholder, minimum };
}

export function normaliseText(value = "") {
  return String(value)
    .toLocaleLowerCase("en-GB")
    .replace(/[’']/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function meaningfulTokens(value) {
  return normaliseText(value)
    .split(" ")
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function stem(token) {
  if (token.length > 5 && token.endsWith("ing")) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith("ers")) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1);
  return token;
}

function scoreService(query, service) {
  const normalQuery = normaliseText(query);
  const queryTokens = meaningfulTokens(query);
  const queryStems = new Set(queryTokens.map(stem));
  const label = normaliseText(service.label);
  const id = normaliseText(service.id.replaceAll("-", " "));
  const taxonomy = normaliseText(service.taxonomy.replaceAll("-", " "));
  const aliases = (service.aliases || []).map(normaliseText).filter(Boolean);
  const haystackTokens = new Set(meaningfulTokens([label, id, taxonomy, ...aliases].join(" ")).map(stem));

  let score = 0;
  const reasons = [];
  for (const alias of aliases) {
    if (normalQuery === alias) {
      score += 150;
      reasons.push(`exactly matches “${alias}”`);
    } else if (alias.length >= 5 && normalQuery.includes(alias)) {
      score += 112 + Math.min(alias.length, 30);
      reasons.push(`mentions “${alias}”`);
    } else {
      const aliasStems = meaningfulTokens(alias).map(stem);
      if (aliasStems.length >= 2 && aliasStems.every((token) => queryStems.has(token))) {
        score += 82 + aliasStems.length * 7;
        reasons.push(`means “${alias}”`);
      }
    }
  }
  if (normalQuery === label || normalQuery === id) {
    score += 140;
    reasons.push("uses the service name");
  } else {
    if (label.length >= 4 && normalQuery.includes(label)) {
      score += 95;
      reasons.push(`mentions “${service.label}”`);
    }
    if (id.length >= 4 && normalQuery.includes(id)) score += 88;
  }

  let matches = 0;
  for (const token of queryStems) {
    if (haystackTokens.has(token)) matches += 1;
  }
  if (matches > 0) {
    score += matches * 18;
    score += Math.round((matches / Math.max(queryStems.size, 1)) * 35);
    if (reasons.length === 0) reasons.push(`shares ${matches} important word${matches === 1 ? "" : "s"}`);
  }
  if (normalQuery.includes(taxonomy) && taxonomy.length > 5) score += 15;
  if (service.id === service.taxonomy && queryTokens.length > 1 && normalQuery !== label) score -= 82;

  return { service, score, reason: reasons[0] || "closest catalogue wording" };
}

function distinctTopMatchesForSegments(query, services) {
  const segments = String(query)
    .split(/(?:\s+(?:and also|also|plus)\s+|[;\n]+)/i)
    .map((part) => part.trim())
    .filter((part) => meaningfulTokens(part).length > 0);
  if (segments.length < 2) return [];
  const matches = segments
    .map((part) => ({ part, match: scoreAndSort(part, services)[0] }))
    .filter(({ match }) => match?.score >= 70);
  const unique = new Map(matches.map(({ part, match }) => [match.service.id, { requestPart: part, ...presentMatch(match) }]));
  return unique.size > 1 ? [...unique.values()] : [];
}

function scoreAndSort(query, services) {
  return services
    .map((service) => scoreService(query, service))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.service.label.localeCompare(b.service.label, "en-GB"));
}

function presentMatch(match) {
  return {
    id: match.service.id,
    label: match.service.label,
    url: match.service.url,
    taxonomy: match.service.taxonomy,
    score: match.score,
    reason: match.reason,
  };
}

export function findServices(query, services, limit = 4) {
  const trimmed = String(query || "").trim();
  const importantWords = meaningfulTokens(trimmed);
  if (importantWords.length === 0) {
    return { query: trimmed, candidates: [], needsClarification: true, clarification: "Tell me what you want changed, repaired or installed." };
  }

  const normal = normaliseText(trimmed);
  const genericIds = GENERIC_AMBIGUITIES.get(normal)
    || (importantWords.length === 1 ? GENERIC_AMBIGUITIES.get(importantWords[0]) : null);
  let ranked = scoreAndSort(trimmed, services);
  if (genericIds) {
    const genericCandidates = genericIds
      .map((id) => services.find((service) => service.id === id))
      .filter(Boolean)
      .map((service) => ({ service, score: 100, reason: `a possible meaning of “${normal}”` }));
    const retained = ranked.filter(({ service }) => !genericIds.includes(service.id));
    ranked = [...genericCandidates, ...retained];
  }

  const candidates = ranked.slice(0, limit).map(presentMatch);
  const top = ranked[0];
  const second = ranked[1];
  const weak = !top || top.score < 48;
  const close = Boolean(top && second && top.score - second.score < 14 && top.score < 130);
  const generic = Boolean(genericIds);
  const needsClarification = weak || close || generic;
  const multiJobMatches = distinctTopMatchesForSegments(trimmed, services);

  let clarification = "";
  if (weak) clarification = "I need one more clue about the trade or the result you want.";
  else if (generic) clarification = `“${trimmed}” can mean several different jobs. Which result is closest?`;
  else if (close) clarification = "Two services look plausible. Choose the closest one before we build the brief.";

  return {
    query: trimmed,
    candidates,
    suggestedServiceId: needsClarification ? null : candidates[0]?.id || null,
    needsClarification,
    clarification,
    multiJobMatches,
  };
}

export function questionsFor(service) {
  if (!service) return [];
  if (Array.isArray(service.questions) && service.questions.length > 0) return service.questions;
  if (TAXONOMY_QUESTIONS[service.taxonomy]) return TAXONOMY_QUESTIONS[service.taxonomy];
  return DEFAULT_QUESTIONS;
}

export function normalisePostcode(value = "") {
  const compact = String(value).toUpperCase().replace(/\s+/g, "").trim();
  if (compact.length <= 3) return compact;
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

export function isUkPostcode(value) {
  return UK_POSTCODE.test(normalisePostcode(value));
}

export function containsContactDetails(value) {
  return CONTACT_IN_TEXT.test(String(value || ""));
}

export function calculateReadiness(state) {
  const service = state.selectedService;
  const questions = questionsFor(service);
  const description = String(state.details?.description || "").trim();
  const answers = state.details?.answers || {};
  const combined = [description, ...Object.values(answers)].join(" ").replace(/\s+/g, " ").trim();
  const answered = questions.filter((item) => String(answers[item.id] || "").trim().length >= item.minimum);
  const descriptionDetailed = description.length >= 35 && combined.length >= 120 && combined.split(/\s+/).length >= 20;
  const noContactInBrief = !containsContactDetails(combined);
  const postcodeStatus = state.postcodeCheck?.status || "unchecked";
  const postcodeReady = ["provider_available", "local_demo_valid"].includes(postcodeStatus)
    && Boolean(state.postcodeCheck?.proof);
  const timeframeReady = Boolean(state.details?.startDate);
  const budgetReady = Boolean(state.details?.budget);
  const permissionReady = state.permission?.confirmed === true
    && state.permission?.version === "webmcp-challenge-test-v1";

  const gates = [
    gate("service", "Correct service chosen", Boolean(service), service ? service.label : "Choose one matching service"),
    gate("description", "Clear, detailed instructions", descriptionDetailed && noContactInBrief, !noContactInBrief ? "Remove contact details from the job brief" : "Add at least 20 useful words across the brief"),
    gate("questions", "Job-specific questions answered", answered.length === questions.length, `${answered.length} of ${questions.length} complete`),
    gate("postcode", "Postcode checked", postcodeReady, postcodeStatus === "format_valid" ? "Format is valid; run the availability check" : "Check a full UK postcode"),
    gate("timing", "Timing selected", timeframeReady, "Choose when you want the work to start"),
    gate("budget", "Budget selected", budgetReady, "Choose a range or ‘not sure’"),
    gate("permission", "Explicit test permission", permissionReady, "Permission cannot be inferred; it must be expressly confirmed"),
  ];
  return {
    ready: gates.every(({ passed }) => passed),
    gates,
    missing: gates.filter(({ passed }) => !passed).map(({ id, label, detail }) => ({ id, label, detail })),
    combinedDetailCharacters: combined.length,
    questionsAnswered: answered.length,
    questionsTotal: questions.length,
  };
}

function gate(id, label, passed, detail) {
  return { id, label, passed, detail };
}

export function redactPostcode(value) {
  const postcode = normalisePostcode(value);
  const parts = postcode.split(" ");
  return parts.length === 2 ? `${parts[0]} •••` : "••••••";
}

export const permissionVersion = "webmcp-challenge-test-v1";

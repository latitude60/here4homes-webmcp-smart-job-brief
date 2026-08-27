import {
  analyseJobQuestions,
  calculateReadiness,
  findServices as matchServices,
  isUkPostcode,
  normalisePostcode,
  permissionVersion,
  questionsFor,
  requestGuardFor,
  suggestedQuestionsFor,
} from "./core.js?v=20260827x";
import { installWebMCP } from "./webmcp.js?v=20260827x";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const escapeHtml = (value = "") => String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));

const [catalogResponse, bootstrapResponse] = await Promise.all([
  fetch("/data/services.json?v=20260827x"),
  fetch("/api/bootstrap", { credentials: "same-origin" }),
]);
if (!catalogResponse.ok || !bootstrapResponse.ok) {
  document.body.innerHTML = "<main class='fatal-error'><h1>Smart Job Brief could not start safely</h1><p>Please refresh the page. Nothing was submitted.</p></main>";
  throw new Error("Bootstrap failed.");
}
const catalog = await catalogResponse.json();
const bootstrap = await bootstrapResponse.json();
const services = catalog.services;

const state = {
  stage: "describe",
  query: "",
  candidates: [],
  selectedService: null,
  routeSelectionReason: "",
  routeDecision: { needsClarification: true, reason: "weak", multipleJobs: false },
  details: { description: "", postcode: "", startDate: "", budget: "", answers: {} },
  provenance: {},
  postcodeCheck: { status: "unchecked", proof: "", message: "" },
  permission: { confirmed: false, version: "", origin: "missing" },
  submission: null,
  webmcp: { status: "checking", tools: [], error: "" },
  activity: [{ text: "Page opened in protected test mode", timestamp: Date.now() }],
};

const subscribers = new Set();
let activitySequence = 0;
let postcodeCheckInFlight = null;
let routeDetectionTimer = null;

function emit() {
  for (const subscriber of subscribers) subscriber(state);
  if ($("#start-origin")) $("#start-origin").textContent = originLabel(state.provenance.startDate);
  if ($("#budget-origin")) $("#budget-origin").textContent = originLabel(state.provenance.budget);
  renderProgress();
  renderReview();
  renderAgentSidebar();
}

function addActivity(text) {
  const previous = state.activity.at(-1)?.text;
  if (previous !== text) state.activity.push({ id: ++activitySequence, text, timestamp: Date.now() });
  state.activity = state.activity.slice(-10);
}

function setOrigin(field, origin, value) {
  state.provenance[field] = value ? origin : "missing";
}

function syncRouteGuard(description) {
  const guard = requestGuardFor(description, services);
  state.routeDecision = {
    needsClarification: guard.blocked,
    reason: guard.reason,
    multipleJobs: guard.multipleJobs,
  };
}

function syncDescription(value, origin = "provided") {
  const description = String(value || "").slice(0, 1200);
  state.query = description.trim();
  state.details.description = description.trim();
  setOrigin("request", origin, state.query);
  setOrigin("description", origin, state.details.description);
  if ($("#request-input").value !== description) $("#request-input").value = description;
  $("#request-count").textContent = String(description.length);
  return state.details.description;
}

function findServiceMatches(request, origin = "provided") {
  const match = matchServices(request, services);
  syncDescription(match.query, origin);
  state.candidates = match.candidates;
  state.routeDecision = {
    needsClarification: match.needsClarification,
    reason: match.clarificationReason,
    multipleJobs: match.multipleJobs,
  };
  state.stage = "route";
  addActivity(match.candidates.length ? `Matched the request to ${match.candidates.length} possible service${match.candidates.length === 1 ? "" : "s"}` : "The request needs another clue");
  renderCandidates(match);
  emit();
  return match;
}

function detectServiceFromDescription(request, { scroll = false } = {}) {
  const match = findServiceMatches(request, "provided");
  if (match.suggestedServiceId && !match.needsClarification) {
    chooseService(match.suggestedServiceId, "inferred", { scroll });
    $("#detect-status").textContent = `Matched to ${state.selectedService.label}`;
  } else if (match.candidates.length) {
    $("#detect-status").textContent = "Choose the closest match below";
  } else {
    $("#detect-status").textContent = "Add one more clue about the result you want";
  }
  return match;
}

function searchServiceCatalog(query) {
  return matchServices(query, services, 8);
}

function chooseService(serviceId, origin = "provided", { scroll = true, allowCatalog = false, selectionReason = "" } = {}) {
  const allowed = allowCatalog || state.candidates.some(({ id }) => id === serviceId) || state.selectedService?.id === serviceId;
  if (!allowed) throw new Error("Choose a service from the current matches.");
  const service = services.find(({ id }) => id === serviceId);
  if (!service) throw new Error("That service is not available.");
  if (allowCatalog && !state.candidates.some(({ id }) => id === service.id)) {
    state.candidates = [{
      id: service.id,
      label: service.label,
      url: service.url,
      taxonomy: service.taxonomy,
      score: 0,
      reason: "returned by the agent’s catalogue search",
    }, ...state.candidates].slice(0, 4);
  }
  const changed = state.selectedService?.id !== service.id;
  state.selectedService = service;
  state.routeSelectionReason = origin === "inferred" ? String(selectionReason || "").trim().slice(0, 240) : "";
  state.stage = "shape";
  setOrigin("service", origin, service.id);
  if (changed) {
    state.details.answers = {};
    for (const key of Object.keys(state.provenance)) if (key.startsWith("answer:")) delete state.provenance[key];
    state.permission = { confirmed: false, version: "", origin: "missing" };
    addActivity(`${origin === "inferred" ? "Suggested" : "Selected"} ${service.label} from the homeowner’s description`);
  }
  renderSelectedService({ scroll });
  emit();
}

function changeService() {
  state.selectedService = null;
  state.routeSelectionReason = "";
  state.stage = "route";
  state.details.answers = {};
  for (const key of Object.keys(state.provenance)) if (key === "service" || key.startsWith("answer:")) delete state.provenance[key];
  state.permission = { confirmed: false, version: "", origin: "missing" };
  $("#details-panel").hidden = true;
  $("#review-panel").hidden = true;
  $("#detect-status").textContent = "Choose a different match below";
  addActivity("Opened the service choices again");
  renderCandidates({ candidates: state.candidates, clarification: "Choose the service that best matches the result you want.", multiJobMatches: [] });
  emit();
  $("#start-panel").scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => $("#request-input").focus({ preventScroll: true }), 350);
}

function updateDetails(input, origin = "provided") {
  if (!state.selectedService) throw new Error("Choose a service first.");
  if (Object.hasOwn(input, "description")) {
    syncDescription(String(input.description || "").trim(), origin);
    syncRouteGuard(state.details.description);
  }
  if (Object.hasOwn(input, "postcode")) {
    const next = normalisePostcode(input.postcode).slice(0, 10);
    if (next !== state.details.postcode) state.postcodeCheck = { status: "unchecked", proof: "", message: "" };
    state.details.postcode = next;
    setOrigin("postcode", origin, next);
    $("#postcode-input").value = next;
    $("#postcode-origin").textContent = originLabel(state.provenance.postcode);
  }
  if (Object.hasOwn(input, "start_date")) {
    const allowed = bootstrap.options.startDates.some(({ value }) => value === input.start_date);
    if (!allowed) throw new Error("Choose a start date from the visible options.");
    state.details.startDate = input.start_date;
    setOrigin("startDate", origin, input.start_date);
    $("#start-input").value = input.start_date;
  }
  if (Object.hasOwn(input, "budget")) {
    const allowed = bootstrap.options.budgets.some(({ value }) => value === input.budget);
    if (!allowed) throw new Error("Choose a budget from the visible options.");
    state.details.budget = input.budget;
    setOrigin("budget", origin, input.budget);
    $("#budget-input").value = input.budget;
  }
  if (Array.isArray(input.answers)) {
    const questions = new Set(questionsFor(state.selectedService).map(({ id }) => id));
    for (const item of input.answers) {
      if (!questions.has(item?.question_id)) throw new Error(`Unknown question ID: ${item?.question_id || "missing"}.`);
      const value = String(item.answer || "").trim().slice(0, 600);
      state.details.answers[item.question_id] = value;
      setOrigin(`answer:${item.question_id}`, origin, value);
    }
  }
  state.stage = "shape";
  addActivity("Updated the visible job brief");
  renderQuestions();
  emit();
}

async function checkPostcode() {
  const postcode = normalisePostcode(state.details.postcode);
  state.details.postcode = postcode;
  $("#postcode-input").value = postcode;
  const message = $("#postcode-message");
  const input = $("#postcode-input");
  const button = $("#postcode-button");

  if (!postcode) {
    state.postcodeCheck = { status: "unchecked", proof: "", message: "" };
    input.removeAttribute("aria-invalid");
    message.className = "field-help";
    message.textContent = "We’ll check it automatically when you leave this field.";
    emit();
    return { ...state.postcodeCheck, postcode };
  }

  if (!isUkPostcode(postcode)) {
    const error = "Enter a full UK postcode, for example SW1A 1AA.";
    state.postcodeCheck = { status: "invalid", proof: "", message: error, postcode };
    input.setAttribute("aria-invalid", "true");
    message.className = "field-help error";
    message.textContent = error;
    button.textContent = "Check";
    addActivity("The postcode needs correcting before it can be checked");
    emit();
    return { ...state.postcodeCheck, postcode };
  }

  if (state.postcodeCheck.proof && state.postcodeCheck.postcode === postcode) {
    return { ...state.postcodeCheck, postcode };
  }
  if (postcodeCheckInFlight?.postcode === postcode) return postcodeCheckInFlight.promise;

  input.setAttribute("aria-busy", "true");
  input.removeAttribute("aria-invalid");
  message.className = "field-help";
  message.textContent = "Checking your postcode…";
  button.disabled = true;
  button.textContent = "Checking…";

  const promise = (async () => {
    try {
      const response = await fetch("/api/postcode/check", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-H4H-CSRF": bootstrap.csrf },
        body: JSON.stringify({ postcode }),
      });
      const payload = await response.json();
      if (!response.ok) {
        const failure = new Error(payload.error || "The postcode could not be checked.");
        failure.status = payload.status || "unavailable";
        throw failure;
      }
      if (normalisePostcode(state.details.postcode) !== postcode) return { status: "superseded", postcode };
      state.details.postcode = payload.postcode;
      state.postcodeCheck = { status: payload.status, proof: payload.proof, message: payload.message, postcode: payload.postcode };
      setOrigin("postcode", state.provenance.postcode || "provided", payload.postcode);
      input.removeAttribute("aria-invalid");
      message.className = "field-help success";
      message.textContent = payload.message;
      button.textContent = "Check again";
      addActivity(bootstrap.mode.providerConnected ? "MyJobQuote confirmed postcode test availability" : "Validated the postcode in local demo mode");
    } catch (error) {
      if (normalisePostcode(state.details.postcode) !== postcode) return { status: "superseded", postcode };
      const status = error.status || "unavailable";
      state.postcodeCheck = { status, proof: "", message: String(error.message), postcode };
      if (status === "invalid") input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
      message.className = "field-help error";
      message.textContent = error.message;
      button.textContent = "Try again";
      addActivity("Postcode check did not pass; nothing was submitted");
    } finally {
      input.removeAttribute("aria-busy");
      button.disabled = false;
      emit();
    }
    return { ...state.postcodeCheck, postcode: state.details.postcode };
  })();
  postcodeCheckInFlight = { postcode, promise };
  try {
    return await promise;
  } finally {
    if (postcodeCheckInFlight?.promise === promise) postcodeCheckInFlight = null;
  }
}

function setPermission(confirmed, origin = "provided", version = permissionVersion) {
  state.permission = { confirmed: confirmed === true, version: confirmed ? version : "", origin: confirmed ? origin : "missing" };
  $("#permission-input").checked = state.permission.confirmed;
  addActivity(confirmed ? "Recorded explicit permission for this test only" : "Removed test permission");
  emit();
}

async function submitTest() {
  const readiness = calculateReadiness(state, services);
  if (!readiness.ready) throw new Error("Every readiness gate must pass first.");
  if (state.submission?.sending) throw new Error("The test is already running.");
  state.submission = { sending: true, accepted: false };
  $("#submit-button").disabled = true;
  $("#submit-message").textContent = "Running server-side checks…";
  addActivity("Started one test-only submission after all gates passed");
  emit();
  try {
    const response = await fetch("/api/test-submit", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-H4H-CSRF": bootstrap.csrf },
      body: JSON.stringify({ state: serialisableState() }),
    });
    const payload = await response.json();
    if (!response.ok) {
      const details = Array.isArray(payload.errors) ? ` ${payload.errors.join(" ")}` : "";
      const error = new Error(`${payload.error || "The safe test did not complete."}${details}`.trim());
      error.uncertain = payload.uncertain === true;
      throw error;
    }
    state.submission = { sending: false, accepted: true, receipt: payload.receipt };
    state.stage = "receipt";
    addActivity("Received a test receipt; no tradespeople were contacted");
    renderReceipt(payload.receipt);
    $("#submit-message").textContent = "";
    emit();
    return payload.receipt;
  } catch (error) {
    state.submission = { sending: false, accepted: false, uncertain: error.uncertain === true, error: error.message };
    $("#submit-message").textContent = error.message;
    addActivity(error.uncertain ? "Locked the session after an uncertain result; no retry will occur" : "The test stopped safely without a receipt");
    emit();
    throw error;
  }
}

function serialisableState() {
  return {
    selectedService: state.selectedService ? { id: state.selectedService.id } : null,
    details: { ...state.details, answers: { ...state.details.answers } },
    postcodeCheck: { ...state.postcodeCheck },
    permission: { confirmed: state.permission.confirmed, version: state.permission.version },
  };
}

function renderCandidates(match) {
  const list = $("#candidate-list");
  const message = $("#match-message");
  message.hidden = !match.clarification;
  message.textContent = match.clarification || "";
  const matchedJobLabels = match.multiJobMatches?.map(({ label }) => escapeHtml(label)) || [];
  const multiple = match.multipleJobs || matchedJobLabels.length > 1
    ? `<div class="multi-job"><strong>This is more than one job.</strong> ${matchedJobLabels.length > 1 ? `I found ${matchedJobLabels.join(" and ")}. ` : ""}For the clearest quotes, build one brief at a time.</div>`
    : "";
  const selectedIsCandidate = state.candidates.some(({ id }) => id === state.selectedService?.id);
  const shownCandidates = state.selectedService && selectedIsCandidate
    ? match.candidates.filter(({ id }) => id === state.selectedService.id)
    : match.candidates;
  list.innerHTML = `${multiple}${shownCandidates.map((candidate, index) => `
    <button class="candidate-card${state.selectedService?.id === candidate.id ? " selected" : ""}" type="button" data-service-id="${escapeHtml(candidate.id)}">
      <span class="candidate-rank">${index + 1}</span>
      <span><strong>${escapeHtml(candidate.label)}</strong><small>${state.selectedService?.id === candidate.id ? `${state.provenance.service === "inferred" ? "Suggested from your description" : "Chosen by you"} · changeable` : `${escapeHtml(candidate.reason)} · opens the exact Here4Homes page`}</small></span>
      <span aria-hidden="true">${state.selectedService?.id === candidate.id ? "✓" : "→"}</span>
    </button>`).join("")}`;
  list.querySelectorAll("[data-service-id]").forEach((button) => button.addEventListener("click", () => chooseService(button.dataset.serviceId, "provided")));
}

function renderSelectedService({ scroll = true } = {}) {
  const selected = state.selectedService;
  $("#details-panel").hidden = false;
  $("#review-panel").hidden = false;
  $("#selected-route").innerHTML = `
    <span class="route-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9l8-6 8 6v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M9 21v-7h6v7"/></svg></span>
    <div><small>${state.provenance.service === "inferred" ? "Suggested Here4Homes route" : "Chosen Here4Homes route"}</small><strong>${escapeHtml(selected.label)}</strong><a href="${escapeHtml(selected.url)}" target="_blank" rel="noopener">${escapeHtml(selected.url)}</a>${state.routeSelectionReason ? `<p class="route-selection-reason"><b>Why this route:</b> ${escapeHtml(state.routeSelectionReason)}</p>` : ""}</div>
    <button class="change-route" id="change-route" type="button">Change</button>`;
  $("#change-route").addEventListener("click", changeService);
  renderCandidates({ candidates: state.candidates, clarification: "", multiJobMatches: [] });
  renderQuestions();
  if (scroll) $("#details-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

const capturedFactLabels = {
  scope: "Work requested",
  size: "Size or quantity",
  area: "Area",
  dimensions: "Dimensions",
  condition: "Current condition",
  ground: "Existing ground",
  material: "Material or style",
  existing: "Removal or relocation",
  access: "Access or surroundings",
  drainage: "Drainage or levels",
  surfaces: "Rooms and surfaces",
  finish: "Desired finish",
  elevations: "Outside walls",
  problem: "Problem and location",
  urgency: "Leak or urgency",
  symptoms: "Fault symptoms",
  property: "Property details",
  permissions: "Plans or permissions",
};

function renderQuestions() {
  const analysis = analyseJobQuestions(state.selectedService, state.details.description, state.details.answers);
  const captured = analysis.filter(({ resolved }) => resolved);
  const questions = analysis.filter(({ resolved }) => !resolved).slice(0, 3);
  $("#captured-details").innerHTML = `
    <strong>We’re already using your description</strong>
    <p>${captured.length ? "These useful details will not be asked for again." : "Nothing has been guessed or added. Keep editing the description above whenever you like."}</p>
    ${captured.length ? `<div class="captured-chips">${captured.map((item) => `<span class="captured-chip"><i>✓</i>${escapeHtml(capturedFactLabels[item.id] || item.label.replace(/\?$/, ""))}</span>`).join("")}</div>` : ""}`;
  const descriptionReady = calculateReadiness(state, services).gates.find(({ id }) => id === "description")?.passed;
  if (questions.length) {
    $("#question-guidance").innerHTML = `<strong>${descriptionReady ? "Optional details that could help" : "A few details could strengthen the brief"}</strong><p>${descriptionReady ? "Your description is already clear enough to continue. Add any of these only if you know the answer." : "Answering one or two of these, or adding the facts to your description above, may help make the job clearer."}</p>`;
  } else {
    $("#question-guidance").innerHTML = "<strong>You’ve covered the useful job details</strong><p>No follow-up questions are needed. Add the practical quote details below when you are ready.</p>";
  }
  $("#question-fields").innerHTML = questions.map((item) => `
    <div class="field-stack">
      <label for="question-${escapeHtml(item.id)}"><span>${escapeHtml(item.label)}</span><small class="optional-note">Optional</small></label>
      <textarea id="question-${escapeHtml(item.id)}" data-question-id="${escapeHtml(item.id)}" maxlength="600" rows="3" placeholder="${escapeHtml(item.placeholder)}">${escapeHtml(state.details.answers[item.id] || "")}</textarea>
    </div>`).join("");
  $$("[data-question-id]").forEach((field) => field.addEventListener("input", () => {
    state.details.answers[field.dataset.questionId] = field.value;
    setOrigin(`answer:${field.dataset.questionId}`, "provided", field.value.trim());
    emit();
  }));
  $$("[data-question-id]").forEach((field) => field.addEventListener("blur", () => {
    const minimum = Number(analysis.find(({ id }) => id === field.dataset.questionId)?.minimum || 1);
    if (field.value.trim().length >= minimum) renderQuestions();
    emit();
  }));
}

function optionLabel(kind, value) {
  return bootstrap.options[kind].find((option) => option.value === value)?.label || value || "Not provided";
}

function originLabel(origin) {
  return origin === "inferred" ? "Inferred" : origin === "provided" ? "Provided" : "Missing";
}

const friendlyReadiness = {
  service: { label: "Choose the kind of work", selector: "#start-panel" },
  one_job: { label: "Keep this brief to one job", selector: "#request-input" },
  description: { label: "Make this a clear, job-ready description", selector: "#request-input" },
  postcode: { label: "Add and check your postcode", selector: "#postcode-input" },
  timing: { label: "Tell us when you’d like the work to start", selector: "#start-input" },
  budget: { label: "Choose a budget, or say you’re not sure", selector: "#budget-input" },
  permission: { label: "Check and confirm your permission", selector: "#permission-input" },
};

function focusReadinessItem(id) {
  const target = document.querySelector(friendlyReadiness[id]?.selector || "#review-panel");
  if (!target) return;
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  if (typeof target.focus === "function") setTimeout(() => target.focus({ preventScroll: true }), 350);
}

function renderReview() {
  if (!state.selectedService) return;
  const questionAnalysis = analyseJobQuestions(state.selectedService, state.details.description, state.details.answers);
  const resolvedQuestions = questionAnalysis.filter(({ resolved }) => resolved);
  const fields = [
    { key: "service", label: "Service page", value: state.selectedService.label },
    { key: "description", label: "Main description", value: state.details.description },
    ...resolvedQuestions.map((item) => ({
      key: item.answered ? `answer:${item.id}` : "description",
      label: capturedFactLabels[item.id] || item.label,
      value: item.answered ? item.answer : "Included in your main description",
    })),
    { key: "postcode", label: "Postcode", value: state.details.postcode },
    { key: "startDate", label: "Timing", value: optionLabel("startDates", state.details.startDate) },
    { key: "budget", label: "Budget", value: optionLabel("budgets", state.details.budget) },
  ];
  $("#provenance-list").innerHTML = fields.map(({ key, label, value }) => {
    const origin = value && value !== "Not provided" ? (state.provenance[key] || "provided") : "missing";
    return `<div class="provenance-item"><i class="origin-${origin}"></i><div><small>${escapeHtml(label)}</small><strong>${escapeHtml(value || "Still needed")}</strong></div><span>${originLabel(origin)}</span></div>`;
  }).join("");

  const readiness = calculateReadiness(state, services);
  const passed = readiness.gates.filter(({ passed: ok }) => ok).length;
  const total = readiness.gates.length;
  const nonPermissionMissing = readiness.missing.filter(({ id }) => id !== "permission");
  const visibleMissing = nonPermissionMissing.length ? nonPermissionMissing : readiness.missing;
  const readinessBlock = $(".readiness-block");
  readinessBlock.classList.toggle("ready", readiness.ready);
  $("#readiness-count").textContent = `${passed} of ${total} complete`;
  $("#readiness-progress").style.width = `${Math.round((passed / total) * 100)}%`;
  $(".readiness-progress").setAttribute("aria-valuenow", String(passed));
  $(".readiness-progress").setAttribute("aria-valuemax", String(total));

  if (readiness.ready) {
    $("#readiness-eyebrow").textContent = "All set";
    $("#readiness-title").textContent = "Your brief is ready";
    $("#readiness-copy").textContent = "Everything needed for the safe test is complete and still editable above.";
    $("#next-needed").innerHTML = '<div class="ready-note"><i>✓</i><span>Nothing else is needed before the test.</span></div>';
    $("#checks-summary").textContent = "See the completed checks";
  } else {
    const permissionOnly = nonPermissionMissing.length === 0 && readiness.missing.some(({ id }) => id === "permission");
    $("#readiness-eyebrow").textContent = permissionOnly ? "One last step" : "Nearly there";
    $("#readiness-title").textContent = permissionOnly ? "Check and give permission" : "A few details left";
    $("#readiness-copy").textContent = permissionOnly
      ? "Please review the brief, then confirm the test permission below."
      : "Complete these next and we’ll keep the rest out of your way.";
    const shown = visibleMissing.slice(0, 3);
    const remaining = Math.max(0, visibleMissing.length - shown.length);
    $("#next-needed").innerHTML = `<p>What to do next</p>${shown.map(({ id }) => `<button class="next-item" type="button" data-readiness-id="${escapeHtml(id)}"><i>!</i><strong>${escapeHtml(friendlyReadiness[id]?.label || "Complete this detail")}</strong><span aria-hidden="true">→</span></button>`).join("")}${remaining ? `<p>And ${remaining} more ${remaining === 1 ? "detail" : "details"} after that.</p>` : ""}`;
    $("#next-needed").querySelectorAll("[data-readiness-id]").forEach((button) => button.addEventListener("click", () => focusReadinessItem(button.dataset.readinessId)));
    $("#checks-summary").textContent = "Why isn’t it ready yet?";
  }
  $("#gate-list").innerHTML = readiness.gates.map((gate) => `<div class="gate ${gate.passed ? "pass" : ""}"><span class="gate-icon">${gate.passed ? "✓" : "·"}</span><div><strong>${escapeHtml(gate.label)}</strong><small>${escapeHtml(gate.passed ? "Complete" : gate.detail)}</small></div></div>`).join("");
  const nonPermissionReady = readiness.gates.filter(({ id }) => id !== "permission").every(({ passed: ok }) => ok);
  $("#permission-input").disabled = !nonPermissionReady || state.submission?.accepted;
  $("#permission-box").classList.toggle("disabled", !nonPermissionReady);
  $("#submit-button").disabled = !readiness.ready || state.submission?.sending || state.submission?.accepted;
}

function renderProgress() {
  const order = { describe: 1, route: 1, shape: 2, review: 3, receipt: 4 };
  const current = order[state.stage] || 1;
  $$(".step").forEach((step, index) => {
    step.classList.toggle("active", index + 1 === current);
    step.classList.toggle("complete", index + 1 < current);
  });
}

function renderAgentSidebar() {
  const status = state.webmcp.status;
  const pill = $("#webmcp-pill");
  pill.classList.toggle("active", status === "active");
  pill.classList.toggle("error", status === "error");
  $("#webmcp-label").textContent = status === "active" ? "WebMCP connected" : status === "unavailable" ? "Manual mode · WebMCP not detected" : status === "error" ? "WebMCP needs attention" : "Checking WebMCP…";
  $("#agent-state").textContent = status === "active" ? `${state.webmcp.tools.length} safe tool${state.webmcp.tools.length === 1 ? "" : "s"} available` : status === "unavailable" ? "Manual journey ready" : "Preparing the journey";
  $("#agent-explanation").textContent = status === "active" ? "The agent sees only the tools appropriate for this stage. It works on the same brief you can see." : "This page still works normally. Open it in a compatible WebMCP browser to collaborate with an agent.";
  $("#tool-count").textContent = String(state.webmcp.tools.length);
  $("#tool-list").innerHTML = state.webmcp.tools.length ? state.webmcp.tools.map((name) => `<span>${escapeHtml(name)}</span>`).join("") : '<span class="empty-tool">No agent tools detected in this browser</span>';
  $("#activity-list").innerHTML = state.activity.slice().reverse().map(({ text }) => `<li><i></i><span>${escapeHtml(text)}</span></li>`).join("");
}

function renderReceipt(receipt) {
  $("#receipt-panel").hidden = false;
  $("#receipt-message").textContent = receipt.message;
  const details = [
    ["Receipt", receipt.id], ["Mode", receipt.mode], ["Service", receipt.service],
    ["Postcode", receipt.postcode], ["Time", new Date(receipt.timestamp).toLocaleString("en-GB")], ["Outcome", receipt.outcome.replaceAll("_", " ")],
  ];
  $("#receipt-details").innerHTML = details.map(([term, value]) => `<div><dt>${escapeHtml(term)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");
  $("#receipt-panel").scrollIntoView({ behavior: "smooth", block: "center" });
}

function populateOptions() {
  for (const [selector, options] of [["#start-input", bootstrap.options.startDates], ["#budget-input", bootstrap.options.budgets]]) {
    const select = $(selector);
    select.insertAdjacentHTML("beforeend", options.map(({ value, label }) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join(""));
  }
  $("#mode-title").textContent = bootstrap.mode.providerConnected ? "MyJobQuote test API connected" : "Credential-free local demo";
  $("#mode-copy").textContent = bootstrap.mode.providerConnected ? "Every external request is fixed to is_test=1. Tracking is absent." : "Server validation is real; the external provider call is simulated. Live mode does not exist.";
}

const controller = {
  getState: () => state,
  subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
  findServices: findServiceMatches,
  searchServices: searchServiceCatalog,
  chooseService,
  updateDetails,
  getVisibleQuestions: () => suggestedQuestionsFor(state.selectedService, state.details.description, state.details.answers, 3)
    .map(({ id, label, placeholder, optional }) => ({ question_id: id, question: label, guidance: placeholder, optional })),
  getChoiceOptions: () => ({ budgets: bootstrap.options.budgets, start_dates: bootstrap.options.startDates }),
  checkPostcode,
  setPermission,
  submitTest,
  setWebMcpStatus(status, tools = [], error = "") {
    const same = state.webmcp.status === status && state.webmcp.error === error && state.webmcp.tools.join("|") === tools.join("|");
    if (same) return;
    state.webmcp = { status, tools, error };
    renderAgentSidebar();
  },
};

populateOptions();
renderProgress();
renderAgentSidebar();

$("#request-form").addEventListener("submit", (event) => {
  event.preventDefault();
  clearTimeout(routeDetectionTimer);
  detectServiceFromDescription($("#request-input").value, { scroll: true });
});
$("#request-input").addEventListener("input", (event) => {
  clearTimeout(routeDetectionTimer);
  const description = syncDescription(event.target.value, "provided");
  if (state.selectedService) {
    syncRouteGuard(description);
    $("#detect-status").textContent = `Matched to ${state.selectedService.label} · changeable below`;
    renderQuestions();
    emit();
    return;
  }
  if (description.length < 10) {
    $("#detect-status").textContent = "Keep going—we need a little more detail";
    emit();
    return;
  }
  $("#detect-status").textContent = "Finding the best service…";
  emit();
  routeDetectionTimer = setTimeout(() => {
    if (!state.selectedService && $("#request-input").value.trim() === description) {
      detectServiceFromDescription(description, { scroll: false });
    }
  }, 700);
});
$$('[data-example]').forEach((button) => button.addEventListener("click", () => {
  clearTimeout(routeDetectionTimer);
  syncDescription(button.dataset.example, "provided");
  detectServiceFromDescription(button.dataset.example, { scroll: true });
}));
$("#postcode-input").addEventListener("input", (event) => {
  state.details.postcode = event.target.value;
  state.postcodeCheck = { status: "unchecked", proof: "", message: "" };
  setOrigin("postcode", "provided", event.target.value.trim());
  event.target.removeAttribute("aria-invalid");
  event.target.removeAttribute("aria-busy");
  $("#postcode-origin").textContent = originLabel(state.provenance.postcode);
  $("#postcode-message").className = "field-help";
  $("#postcode-message").textContent = "We’ll check it automatically when you leave this field.";
  $("#postcode-button").textContent = "Check";
  emit();
});
$("#postcode-input").addEventListener("blur", () => {
  if (state.details.postcode.trim()) checkPostcode();
});
$("#postcode-button").addEventListener("click", checkPostcode);
$("#start-input").addEventListener("change", (event) => {
  state.details.startDate = event.target.value;
  setOrigin("startDate", "provided", event.target.value);
  emit();
});
$("#budget-input").addEventListener("change", (event) => {
  state.details.budget = event.target.value;
  setOrigin("budget", "provided", event.target.value);
  emit();
});
$("#permission-input").addEventListener("change", (event) => setPermission(event.target.checked, "provided", permissionVersion));
$("#submit-button").addEventListener("click", () => submitTest().catch(() => {}));
$$('[data-scroll]').forEach((button) => button.addEventListener("click", () => document.getElementById(button.dataset.scroll).scrollIntoView({ behavior: "smooth" })));

await installWebMCP({ controller });

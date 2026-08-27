import {
  calculateReadiness,
  findServices as matchServices,
  normalisePostcode,
  permissionVersion,
  questionsFor,
} from "./core.js";
import { installWebMCP } from "./webmcp.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const escapeHtml = (value = "") => String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));

const [catalogResponse, bootstrapResponse] = await Promise.all([
  fetch("/data/services.json"),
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

function emit() {
  for (const subscriber of subscribers) subscriber(state);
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

function findServiceMatches(request, origin = "provided") {
  const match = matchServices(request, services);
  state.query = match.query;
  state.candidates = match.candidates;
  state.stage = "route";
  setOrigin("request", origin, match.query);
  addActivity(match.candidates.length ? `Matched the request to ${match.candidates.length} possible service${match.candidates.length === 1 ? "" : "s"}` : "The request needs another clue");
  renderCandidates(match);
  emit();
  return match;
}

function chooseService(serviceId, origin = "provided") {
  const allowed = state.candidates.some(({ id }) => id === serviceId) || state.selectedService?.id === serviceId;
  if (!allowed) throw new Error("Choose a service from the current matches.");
  const service = services.find(({ id }) => id === serviceId);
  if (!service) throw new Error("That service is not available.");
  const changed = state.selectedService?.id !== service.id;
  state.selectedService = service;
  state.stage = "shape";
  setOrigin("service", origin, service.id);
  if (changed) {
    state.details.answers = {};
    for (const key of Object.keys(state.provenance)) if (key.startsWith("answer:")) delete state.provenance[key];
    state.permission = { confirmed: false, version: "", origin: "missing" };
    addActivity(`Selected ${service.label} and opened its tailored questions`);
  }
  renderSelectedService();
  emit();
}

function updateDetails(input, origin = "provided") {
  if (!state.selectedService) throw new Error("Choose a service first.");
  if (Object.hasOwn(input, "description")) {
    state.details.description = String(input.description || "").trim().slice(0, 1200);
    setOrigin("description", origin, state.details.description);
    $("#description-input").value = state.details.description;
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
      const field = document.querySelector(`[data-question-id="${CSS.escape(item.question_id)}"]`);
      if (field) field.value = value;
      const originLabelElement = document.querySelector(`[data-question-origin="${CSS.escape(item.question_id)}"]`);
      if (originLabelElement) originLabelElement.textContent = originLabel(state.provenance[`answer:${item.question_id}`]);
    }
  }
  state.stage = "shape";
  addActivity("Updated the visible job brief");
  emit();
}

async function checkPostcode() {
  const postcode = normalisePostcode(state.details.postcode);
  state.details.postcode = postcode;
  $("#postcode-input").value = postcode;
  const message = $("#postcode-message");
  message.className = "field-help";
  message.textContent = "Checking safely…";
  $("#postcode-button").disabled = true;
  try {
    const response = await fetch("/api/postcode/check", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-H4H-CSRF": bootstrap.csrf },
      body: JSON.stringify({ postcode }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "The postcode could not be checked.");
    state.details.postcode = payload.postcode;
    state.postcodeCheck = { status: payload.status, proof: payload.proof, message: payload.message };
    setOrigin("postcode", state.provenance.postcode || "provided", payload.postcode);
    message.className = "field-help success";
    message.textContent = payload.message;
    addActivity(bootstrap.mode.providerConnected ? "MyJobQuote confirmed postcode test availability" : "Validated the postcode in local demo mode");
  } catch (error) {
    state.postcodeCheck = { status: "invalid", proof: "", message: String(error.message) };
    message.className = "field-help error";
    message.textContent = error.message;
    addActivity("Postcode check did not pass; nothing was submitted");
  } finally {
    $("#postcode-button").disabled = false;
    emit();
  }
  return { ...state.postcodeCheck, postcode: state.details.postcode };
}

function setPermission(confirmed, origin = "provided", version = permissionVersion) {
  state.permission = { confirmed: confirmed === true, version: confirmed ? version : "", origin: confirmed ? origin : "missing" };
  $("#permission-input").checked = state.permission.confirmed;
  addActivity(confirmed ? "Recorded explicit permission for this test only" : "Removed test permission");
  emit();
}

async function submitTest() {
  const readiness = calculateReadiness(state);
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
  const multiple = match.multiJobMatches?.length > 1
    ? `<div class="multi-job"><strong>This may be more than one job.</strong> I found ${match.multiJobMatches.map(({ label }) => escapeHtml(label)).join(" and ")}. For the clearest quotes, build one brief at a time.</div>`
    : "";
  list.innerHTML = `${multiple}${match.candidates.map((candidate, index) => `
    <button class="candidate-card" type="button" data-service-id="${escapeHtml(candidate.id)}">
      <span class="candidate-rank">${index + 1}</span>
      <span><strong>${escapeHtml(candidate.label)}</strong><small>${escapeHtml(candidate.reason)} · opens the exact Here4Homes page</small></span>
      <span aria-hidden="true">→</span>
    </button>`).join("")}`;
  list.querySelectorAll("[data-service-id]").forEach((button) => button.addEventListener("click", () => chooseService(button.dataset.serviceId, "provided")));
}

function renderSelectedService() {
  const selected = state.selectedService;
  $("#details-panel").classList.remove("is-locked");
  $("#details-locked").hidden = true;
  $("#details-content").hidden = false;
  $("#review-panel").classList.remove("is-locked");
  $("#review-locked").hidden = true;
  $("#review-content").hidden = false;
  $("#selected-route").innerHTML = `
    <span class="route-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9l8-6 8 6v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M9 21v-7h6v7"/></svg></span>
    <div><small>Correct Here4Homes route</small><strong>${escapeHtml(selected.label)}</strong><a href="${escapeHtml(selected.url)}" target="_blank" rel="noopener">${escapeHtml(selected.url)}</a></div>
    <button class="change-route" id="change-route" type="button">Change</button>`;
  $("#change-route").addEventListener("click", () => $("#start-panel").scrollIntoView({ behavior: "smooth" }));
  $("#description-input").value = state.details.description || state.query;
  if (!state.details.description && state.query) {
    state.details.description = state.query;
    setOrigin("description", "provided", state.query);
  }
  renderQuestions();
  $("#details-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderQuestions() {
  const questions = questionsFor(state.selectedService);
  $("#question-fields").innerHTML = questions.map((item) => `
    <div class="field-stack">
      <label for="question-${escapeHtml(item.id)}"><span>${escapeHtml(item.label)}</span><small data-question-origin="${escapeHtml(item.id)}">${escapeHtml(originLabel(state.provenance[`answer:${item.id}`]))}</small></label>
      <textarea id="question-${escapeHtml(item.id)}" data-question-id="${escapeHtml(item.id)}" maxlength="600" rows="3" placeholder="${escapeHtml(item.placeholder)}">${escapeHtml(state.details.answers[item.id] || "")}</textarea>
    </div>`).join("");
  $$("[data-question-id]").forEach((field) => field.addEventListener("input", () => {
    state.details.answers[field.dataset.questionId] = field.value;
    setOrigin(`answer:${field.dataset.questionId}`, "provided", field.value.trim());
    document.querySelector(`[data-question-origin="${CSS.escape(field.dataset.questionId)}"]`).textContent = originLabel(state.provenance[`answer:${field.dataset.questionId}`]);
    emit();
  }));
}

function optionLabel(kind, value) {
  return bootstrap.options[kind].find((option) => option.value === value)?.label || value || "Not provided";
}

function originLabel(origin) {
  return origin === "inferred" ? "Inferred" : origin === "provided" ? "Provided" : "Missing";
}

function renderReview() {
  if (!state.selectedService) return;
  const questions = questionsFor(state.selectedService);
  const fields = [
    { key: "service", label: "Service page", value: state.selectedService.label },
    { key: "description", label: "Main description", value: state.details.description },
    ...questions.map((item) => ({ key: `answer:${item.id}`, label: item.label, value: state.details.answers[item.id] })),
    { key: "postcode", label: "Postcode", value: state.details.postcode },
    { key: "startDate", label: "Timing", value: optionLabel("startDates", state.details.startDate) },
    { key: "budget", label: "Budget", value: optionLabel("budgets", state.details.budget) },
  ];
  $("#provenance-list").innerHTML = fields.map(({ key, label, value }) => {
    const origin = value && value !== "Not provided" ? (state.provenance[key] || "provided") : "missing";
    return `<div class="provenance-item"><i class="origin-${origin}"></i><div><small>${escapeHtml(label)}</small><strong>${escapeHtml(value || "Still needed")}</strong></div><span>${originLabel(origin)}</span></div>`;
  }).join("");

  const readiness = calculateReadiness(state);
  const passed = readiness.gates.filter(({ passed: ok }) => ok).length;
  $("#readiness-score").innerHTML = `<b>${passed}</b><span>of ${readiness.gates.length}</span>`;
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
  chooseService,
  updateDetails,
  getVisibleQuestions: () => questionsFor(state.selectedService).map(({ id, label, placeholder }) => ({ question_id: id, question: label, guidance: placeholder })),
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
  findServiceMatches($("#request-input").value, "provided");
});
$("#request-input").addEventListener("input", (event) => { $("#request-count").textContent = String(event.target.value.length); });
$$('[data-example]').forEach((button) => button.addEventListener("click", () => {
  $("#request-input").value = button.dataset.example;
  $("#request-count").textContent = String(button.dataset.example.length);
  findServiceMatches(button.dataset.example, "provided");
}));
$("#description-input").addEventListener("input", (event) => {
  state.details.description = event.target.value;
  setOrigin("description", "provided", event.target.value.trim());
  emit();
});
$("#postcode-input").addEventListener("input", (event) => {
  state.details.postcode = event.target.value;
  state.postcodeCheck = { status: "unchecked", proof: "", message: "" };
  setOrigin("postcode", "provided", event.target.value.trim());
  $("#postcode-origin").textContent = originLabel(state.provenance.postcode);
  $("#postcode-message").className = "field-help";
  $("#postcode-message").textContent = "Used to check that the service is available.";
  emit();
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

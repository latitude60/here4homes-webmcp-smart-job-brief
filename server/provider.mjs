const PROVIDER_BASE_URL = "https://www.myjobquote.co.uk/api/v1";
const TEST_FLAG = "1";
const CACHE_MS = 24 * 60 * 60 * 1000;

export function slugify(label) {
  return String(label || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120) || "choice";
}

function enabledRow(row) {
  return row && row.enabled !== false && String(row.status || "").toLowerCase() !== "disabled";
}

function labelFor(row) {
  for (const key of ["name", "title", "label", "value", "description"]) {
    if (typeof row?.[key] === "string" && row[key].trim()) return row[key].trim().slice(0, 150);
  }
  return "";
}

function rowsFrom(payload, keys) {
  for (const key of keys) {
    if (Array.isArray(payload?.[key])) return payload[key];
    if (Array.isArray(payload?.data?.[key])) return payload.data[key];
  }
  return Array.isArray(payload) ? payload : [];
}

function choicesFromRows(rows) {
  const seen = new Map();
  const choices = [];
  for (const row of rows) {
    const id = Number.parseInt(row?.id, 10);
    const label = labelFor(row);
    if (!Number.isSafeInteger(id) || id < 1 || !label || !enabledRow(row)) continue;
    const base = slugify(label);
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    choices.push({ id, label, base });
  }
  const duplicateBases = new Set([...seen].filter(([, count]) => count > 1).map(([base]) => base));
  return choices.map(({ id, label, base }) => ({ id, label, value: duplicateBases.has(base) ? `${base}-${id}` : base }));
}

function categoryChoices(payload) {
  const categories = rowsFrom(payload, ["categories"]);
  const jobs = [];
  for (const row of categories) {
    const children = ["children", "subcategories", "sub_categories", "jobs", "categories"]
      .map((key) => row?.[key])
      .find(Array.isArray);
    if (Array.isArray(children)) {
      jobs.push(...children.filter(enabledRow));
      continue;
    }
    const owner = Number.parseInt(row?.owner, 10);
    if (Number.isSafeInteger(owner) && owner > 0 && enabledRow(row)) jobs.push(row);
  }
  return choicesFromRows(jobs);
}

function sanitisedErrors(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const allowed = new Set(["job", "description", "budget", "start_date", "postcode", "first_name", "last_name", "email", "phone_number", "terms_agree", "privacy_agree"]);
  const output = {};
  for (const [field, messages] of Object.entries(value)) {
    if (!allowed.has(field)) continue;
    output[field] = (Array.isArray(messages) ? messages : [messages])
      .filter((message) => typeof message === "string" && message)
      .map((message) => message.slice(0, 300));
  }
  return output;
}

export function immutableTestPayload(normalised, syntheticContact) {
  return {
    job: String(normalised.job || ""),
    description: String(normalised.description || ""),
    budget: String(normalised.budget || ""),
    start_date: String(normalised.start_date || ""),
    postcode: String(normalised.postcode || ""),
    first_name: syntheticContact.firstName,
    last_name: syntheticContact.lastName,
    email: syntheticContact.email,
    phone_number: syntheticContact.phone,
    is_test: TEST_FLAG,
    terms_agree: "1",
    privacy_agree: "1",
  };
}

export class ProviderTestClient {
  #cache = null;

  constructor({ apiKey, syntheticContact, fetchImpl = fetch }) {
    if (!apiKey) throw new Error("MYJOBQUOTE_API_KEY is required when provider test mode is enabled.");
    for (const [key, value] of Object.entries(syntheticContact)) {
      if (!String(value || "").trim()) throw new Error(`Synthetic provider contact field ${key} is required.`);
    }
    this.apiKey = apiKey;
    this.syntheticContact = syntheticContact;
    this.fetchImpl = fetchImpl;
  }

  async #request(path, { method = "GET", body = null } = {}) {
    const headers = { Apiauthorization: this.apiKey, Accept: "application/json" };
    if (body) headers["Content-Type"] = "application/x-www-form-urlencoded";
    const response = await this.fetchImpl(`${PROVIDER_BASE_URL}${path}`, {
      method,
      headers,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    const text = (await response.text()).slice(0, 262144);
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    return { status: response.status, data, retryAfter: Number.parseInt(response.headers.get("retry-after") || "0", 10) || 0 };
  }

  async #getJson(path) {
    const response = await this.#request(path);
    if (response.status < 200 || response.status >= 300 || !response.data) {
      throw new Error("Provider metadata is unavailable.");
    }
    return response.data;
  }

  async metadata() {
    if (this.#cache && this.#cache.expiresAt > Date.now()) return this.#cache.value;
    const [categories, budgets, startDates] = await Promise.all([
      this.#getJson("/categories"),
      this.#getJson("/budgets"),
      this.#getJson("/startdates"),
    ]);
    const value = {
      jobs: categoryChoices(categories),
      budgets: choicesFromRows(rowsFrom(budgets, ["budgets"])),
      startDates: choicesFromRows(rowsFrom(startDates, ["startdates", "start_dates"])),
    };
    if (!value.jobs.length || !value.budgets.length || !value.startDates.length) {
      throw new Error("Provider metadata failed schema validation.");
    }
    this.#cache = { expiresAt: Date.now() + CACHE_MS, value };
    return value;
  }

  async checkPostcode(postcode) {
    const body = new URLSearchParams({ postcode }).toString();
    const response = await this.#request("/postcodes/check", { method: "POST", body });
    const success = response.data?.success;
    if (response.status === 429) return { status: "rate_limited", retryAfter: response.retryAfter };
    if ([401, 403].includes(response.status) || response.status >= 500 || !response.data) return { status: "unavailable" };
    if (response.status >= 200 && response.status < 300 && [true, 1, "1"].includes(success)) return { status: "provider_available" };
    if ([false, 0, "0"].includes(success) || ([400, 422].includes(response.status) && response.data?.errors?.postcode)) return { status: "invalid" };
    return { status: "unavailable" };
  }

  async submitTest(normalised) {
    const payload = immutableTestPayload(normalised, this.syntheticContact);
    const response = await this.#request("/quotes/create", {
      method: "POST",
      body: new URLSearchParams(payload).toString(),
    });
    if ([401, 403].includes(response.status)) return { status: "configuration_error" };
    if (response.status === 429) return { status: "rate_limited", retryAfter: response.retryAfter };
    if (response.status >= 500 || !response.data) return { status: "unknown" };
    const success = response.data.success;
    if (response.status >= 200 && response.status < 300 && [true, 1, "1"].includes(success)) {
      return { status: "test_accepted" };
    }
    if ([false, 0, "0"].includes(success) || ([400, 422].includes(response.status) && response.data.errors)) {
      return { status: "rejected", errors: sanitisedErrors(response.data.errors) };
    }
    return { status: "unknown" };
  }
}

export { PROVIDER_BASE_URL };

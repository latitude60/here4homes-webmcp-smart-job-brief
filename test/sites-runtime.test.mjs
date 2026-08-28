import assert from "node:assert/strict";
import test from "node:test";
import {
  bootstrapResponse,
  postcodeResponse,
  submitResponse,
} from "../server/sites-runtime.mjs";

const origin = "https://smart-job-brief.example";

function request(path, { method = "GET", cookie = "", csrf = "", body, requestOrigin = origin } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (csrf) headers["x-h4h-csrf"] = csrf;
  if (body !== undefined) headers["content-type"] = "application/json";
  if (requestOrigin) headers.origin = requestOrigin;
  return new Request(`${origin}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function cookiePair(response) {
  return response.headers.get("set-cookie").split(";", 1)[0];
}

async function session() {
  const response = bootstrapResponse(request("/api/bootstrap", { requestOrigin: "" }));
  return {
    response,
    payload: await response.json(),
    cookie: cookiePair(response),
  };
}

async function checkedPostcode(activeSession, postcode = "SW1A 1AA") {
  const response = await postcodeResponse(request("/api/postcode/check", {
    method: "POST",
    cookie: activeSession.cookie,
    csrf: activeSession.payload.csrf,
    body: { postcode },
  }));
  return { response, payload: await response.json() };
}

function validState(proof) {
  return {
    state: {
      selectedService: { id: "artificial-grass" },
      details: {
        description: "Our muddy, patchy back lawn needs replacing with artificial grass that drains well and is safe for our dog.",
        postcode: "SW1A 1AA",
        startDate: "within-1-month",
        budget: "1000-2500",
        answers: {},
      },
      postcodeCheck: { status: "local_demo_valid", proof },
      permission: { confirmed: true, version: "webmcp-challenge-test-v1" },
    },
  };
}

test("Sites bootstrap is explicitly credential-free and incapable of live writes", async () => {
  const activeSession = await session();
  assert.equal(activeSession.response.status, 200);
  assert.equal(activeSession.payload.ok, true);
  assert.equal(activeSession.payload.serviceCount, 222);
  assert.equal(activeSession.payload.mode.mode, "local_demo");
  assert.equal(activeSession.payload.mode.providerConnected, false);
  assert.equal(activeSession.payload.mode.liveSubmissionsPossible, false);
  assert.equal(activeSession.payload.mode.trackingWritesPossible, false);
  assert.match(activeSession.cookie, /^h4h_webmcp_session=[A-Za-z0-9_-]{43}$/u);
  assert.equal(activeSession.response.headers.get("x-frame-options"), "DENY");
});

test("Sites postcode endpoint rejects a missing or cross-origin session", async () => {
  const activeSession = await session();
  const missingOrigin = await postcodeResponse(request("/api/postcode/check", {
    method: "POST",
    cookie: activeSession.cookie,
    csrf: activeSession.payload.csrf,
    body: { postcode: "SW1A 1AA" },
    requestOrigin: "",
  }));
  assert.equal(missingOrigin.status, 403);

  const crossOrigin = await postcodeResponse(request("/api/postcode/check", {
    method: "POST",
    cookie: activeSession.cookie,
    csrf: activeSession.payload.csrf,
    body: { postcode: "SW1A 1AA" },
    requestOrigin: "https://attacker.example",
  }));
  assert.equal(crossOrigin.status, 403);
});

test("Sites postcode endpoint flags invalid UK input and signs valid input", async () => {
  const activeSession = await session();
  const invalid = await checkedPostcode(activeSession, "NOT A POSTCODE");
  assert.equal(invalid.response.status, 422);
  assert.equal(invalid.payload.status, "invalid");

  const valid = await checkedPostcode(activeSession);
  assert.equal(valid.response.status, 200);
  assert.equal(valid.payload.status, "local_demo_valid");
  assert.match(valid.payload.proof, /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/u);
});

test("Sites submission accepts a fully gated brief and blocks a repeat", async () => {
  const activeSession = await session();
  const checked = await checkedPostcode(activeSession);
  const body = validState(checked.payload.proof);
  const accepted = await submitResponse(request("/api/test-submit", {
    method: "POST",
    cookie: activeSession.cookie,
    csrf: activeSession.payload.csrf,
    body,
  }));
  const receipt = await accepted.json();
  assert.equal(accepted.status, 200);
  assert.equal(receipt.accepted, true);
  assert.equal(receipt.receipt.outcome, "local_demo_accepted");
  assert.equal(receipt.receipt.mode, "Hosted competition demo");
  assert.equal(receipt.receipt.service, "Artificial grass");
  assert.doesNotMatch(receipt.receipt.postcode, /SW1A 1AA/u);

  const finalCookie = cookiePair(accepted);
  const repeated = await submitResponse(request("/api/test-submit", {
    method: "POST",
    cookie: `${activeSession.cookie}; ${finalCookie}`,
    csrf: activeSession.payload.csrf,
    body,
  }));
  assert.equal(repeated.status, 409);
});

test("Sites postcode proofs cannot be tampered with or moved between sessions", async () => {
  const firstSession = await session();
  const secondSession = await session();
  const checked = await checkedPostcode(firstSession);
  const tamperedProof = `${checked.payload.proof.slice(0, -1)}${checked.payload.proof.endsWith("A") ? "B" : "A"}`;

  const tampered = await submitResponse(request("/api/test-submit", {
    method: "POST",
    cookie: firstSession.cookie,
    csrf: firstSession.payload.csrf,
    body: validState(tamperedProof),
  }));
  assert.equal(tampered.status, 422);

  const moved = await submitResponse(request("/api/test-submit", {
    method: "POST",
    cookie: secondSession.cookie,
    csrf: secondSession.payload.csrf,
    body: validState(checked.payload.proof),
  }));
  assert.equal(moved.status, 422);
});

import { createServer } from "node:http";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isUkPostcode, normalisePostcode, redactPostcode } from "../public/core.js";
import { ProviderTestClient } from "./provider.mjs";
import { FALLBACK_OPTIONS, validateSubmission } from "./validation.mjs";

const serverDirectory = resolve(fileURLToPath(new URL(".", import.meta.url)));
const projectRoot = resolve(serverDirectory, "..");
const publicRoot = resolve(projectRoot, "public");
const catalogPayload = JSON.parse(await readFile(join(publicRoot, "data", "services.json"), "utf8"));
const services = catalogPayload.services;
const port = Number.parseInt(process.env.PORT || "4173", 10);
const providerEnabled = process.env.H4H_PROVIDER_TEST_ENABLED === "true";
const proofSecret = randomBytes(32);
const sessions = new Map();

const provider = providerEnabled
  ? new ProviderTestClient({
      apiKey: process.env.MYJOBQUOTE_API_KEY,
      syntheticContact: {
        firstName: process.env.H4H_TEST_FIRST_NAME,
        lastName: process.env.H4H_TEST_LAST_NAME,
        email: process.env.H4H_TEST_EMAIL,
        phone: process.env.H4H_TEST_PHONE,
      },
    })
  : null;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function securityHeaders() {
  return {
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  };
}

function json(response, status, payload, extraHeaders = {}) {
  response.writeHead(status, { ...securityHeaders(), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders });
  response.end(JSON.stringify(payload));
}

function parseCookies(request) {
  return Object.fromEntries(String(request.headers.cookie || "").split(";").map((part) => part.trim().split("=")).filter(([key, value]) => key && value));
}

function secureRequest(request) {
  return request.socket.encrypted || request.headers["x-forwarded-proto"] === "https";
}

function getSession(request, response, create = false) {
  const id = parseCookies(request).h4h_webmcp_session;
  let session = id ? sessions.get(id) : null;
  if (!session && create) {
    const sessionId = randomBytes(24).toString("base64url");
    session = { id: sessionId, csrf: randomBytes(24).toString("base64url"), createdAt: Date.now(), attempts: 0, submissionState: "open" };
    sessions.set(sessionId, session);
    const secure = secureRequest(request) ? "; Secure" : "";
    response.setHeader("Set-Cookie", `h4h_webmcp_session=${sessionId}; Path=/; HttpOnly; SameSite=Strict; Max-Age=7200${secure}`);
  }
  return session;
}

function expectedOrigin(request) {
  const protocol = secureRequest(request) ? "https" : "http";
  return `${protocol}://${request.headers.host}`;
}

function authorisedPost(request, session) {
  return Boolean(
    session
    && request.headers.origin === expectedOrigin(request)
    && request.headers["x-h4h-csrf"] === session.csrf
    && request.headers["content-type"]?.startsWith("application/json"),
  );
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 32768) throw new Error("request_too_large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function signPostcodeProof(session, postcode, status) {
  const data = Buffer.from(JSON.stringify({ session: session.id, postcode, status, expires: Date.now() + 10 * 60 * 1000 })).toString("base64url");
  const signature = createHmac("sha256", proofSecret).update(data).digest("base64url");
  return `${data}.${signature}`;
}

function verifyPostcodeProof(session, proof, postcode) {
  try {
    if (typeof proof !== "string") return { ok: false };
    const [data, signature, extra] = proof.split(".");
    if (!data || !signature || extra) return { ok: false };
    const expected = createHmac("sha256", proofSecret).update(data).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return { ok: false };
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    const allowedStatus = providerEnabled ? "provider_available" : "local_demo_valid";
    if (payload.session !== session.id || payload.postcode !== postcode || payload.status !== allowedStatus || payload.expires < Date.now()) return { ok: false };
    return { ok: true, status: payload.status };
  } catch {
    return { ok: false };
  }
}

async function currentOptions() {
  if (!provider) return FALLBACK_OPTIONS;
  const metadata = await provider.metadata();
  return {
    budgets: metadata.budgets.map(({ value, label }) => ({ value, label })),
    startDates: metadata.startDates.map(({ value, label }) => ({ value, label })),
  };
}

function publicMode() {
  return {
    mode: providerEnabled ? "provider_test" : "local_demo",
    providerConnected: providerEnabled,
    liveSubmissionsPossible: false,
    trackingWritesPossible: false,
    contactIdentity: "server-controlled synthetic test identity",
  };
}

async function handleBootstrap(request, response) {
  const session = getSession(request, response, true);
  try {
    const options = await currentOptions();
    json(response, 200, { ok: true, csrf: session.csrf, mode: publicMode(), options, serviceCount: services.length });
  } catch {
    json(response, 503, { ok: false, error: "The provider test catalogue is temporarily unavailable." });
  }
}

async function handlePostcode(request, response) {
  const session = getSession(request, response, false);
  if (!authorisedPost(request, session)) return json(response, 403, { ok: false, error: "This page session could not be verified." });
  if (++session.attempts > 12) return json(response, 429, { ok: false, error: "Too many checks in this test session." });
  let body;
  try { body = await readJsonBody(request); } catch { return json(response, 400, { ok: false, error: "The postcode request was not valid." }); }
  const postcode = normalisePostcode(body.postcode || "");
  if (!isUkPostcode(postcode)) return json(response, 422, { ok: false, status: "invalid", error: "Enter a full UK postcode, for example SW1A 1AA." });

  if (!provider) {
    const status = "local_demo_valid";
    return json(response, 200, {
      ok: true,
      status,
      postcode,
      proof: signPostcodeProof(session, postcode, status),
      message: "The UK format is valid. Provider availability is simulated in this credential-free local demo.",
    });
  }

  let checked;
  try { checked = await provider.checkPostcode(postcode); } catch { checked = { status: "unavailable" }; }
  if (checked.status === "provider_available") {
    return json(response, 200, { ok: true, status: checked.status, postcode, proof: signPostcodeProof(session, postcode, checked.status), message: "MyJobQuote confirmed that this postcode is available for test validation." });
  }
  if (checked.status === "invalid") return json(response, 422, { ok: false, status: "invalid", error: "MyJobQuote could not accept this postcode." });
  if (checked.status === "rate_limited") return json(response, 429, { ok: false, status: "rate_limited", error: "The postcode checker is busy. Please wait before trying again." });
  return json(response, 503, { ok: false, status: "unavailable", error: "The postcode could not be checked safely. Nothing was submitted." });
}

function receiptId() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `H4H-TEST-${date}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

async function handleSubmit(request, response) {
  const session = getSession(request, response, false);
  if (!authorisedPost(request, session)) return json(response, 403, { ok: false, error: "This page session could not be verified." });
  if (session.submissionState !== "open") return json(response, 409, { ok: false, error: "This test session has already reached a final or uncertain outcome. It will not be retried." });
  let body;
  try { body = await readJsonBody(request); } catch { return json(response, 400, { ok: false, error: "The shared brief could not be read." }); }

  let options;
  try { options = await currentOptions(); } catch { return json(response, 503, { ok: false, error: "The provider test catalogue is temporarily unavailable." }); }
  const validated = validateSubmission(body, {
    services,
    options,
    verifyPostcodeProof: (proof, postcode) => verifyPostcodeProof(session, proof, postcode),
  });
  if (!validated.ok) return json(response, 422, { ok: false, error: "The brief is not ready to submit.", errors: validated.errors, readiness: validated.readiness });

  session.submissionState = "sending";
  const id = receiptId();
  if (!provider) {
    session.submissionState = "accepted";
    return json(response, 200, {
      ok: true,
      accepted: true,
      receipt: {
        id,
        outcome: "local_demo_accepted",
        mode: "Local competition demo",
        service: validated.service.label,
        pageUrl: validated.service.url,
        postcode: redactPostcode(validated.postcode),
        timestamp: new Date().toISOString(),
        message: "All gates passed. No external API was called and no tradespeople were contacted.",
      },
    });
  }

  const metadata = await provider.metadata();
  const job = metadata.jobs.find(({ value }) => value === validated.service.id);
  const budget = metadata.budgets.find(({ value }) => value === validated.budget.value);
  const startDate = metadata.startDates.find(({ value }) => value === validated.startDate.value);
  if (!job || !budget || !startDate) {
    session.submissionState = "open";
    return json(response, 422, { ok: false, error: "This service or option is not currently available in the provider test catalogue." });
  }

  let providerResult;
  try {
    providerResult = await provider.submitTest({
      job: job.id,
      description: validated.providerDescription,
      budget: budget.id,
      start_date: startDate.id,
      postcode: validated.postcode,
    });
  } catch {
    providerResult = { status: "unknown" };
  }

  if (providerResult.status === "test_accepted") {
    session.submissionState = "accepted";
    return json(response, 200, {
      ok: true,
      accepted: true,
      receipt: {
        id,
        outcome: "provider_test_accepted",
        mode: "MyJobQuote test mode (is_test=1)",
        service: validated.service.label,
        pageUrl: validated.service.url,
        postcode: redactPostcode(validated.postcode),
        timestamp: new Date().toISOString(),
        message: "MyJobQuote acknowledged the test. No live lead or tracking row was created and no tradespeople were contacted.",
      },
    });
  }
  if (providerResult.status === "rejected") {
    session.submissionState = "open";
    return json(response, 422, { ok: false, error: "MyJobQuote rejected one or more test fields.", fields: providerResult.errors });
  }
  if (providerResult.status === "rate_limited") {
    session.submissionState = "open";
    return json(response, 429, { ok: false, error: "The provider test endpoint is busy. Nothing will be retried automatically." });
  }
  session.submissionState = "uncertain";
  return json(response, 502, { ok: false, uncertain: true, error: "The provider result was uncertain. The app has locked this session and will not retry automatically." });
}

async function serveStatic(request, response, pathname) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  let decoded;
  try { decoded = decodeURIComponent(requested); } catch { return json(response, 400, { ok: false, error: "Bad path." }); }
  const candidate = normalize(join(publicRoot, decoded));
  if (candidate !== publicRoot && !candidate.startsWith(`${publicRoot}${sep}`)) return json(response, 404, { ok: false, error: "Not found." });
  try {
    const contents = await readFile(candidate);
    response.writeHead(200, {
      ...securityHeaders(),
      "Content-Type": mimeTypes[extname(candidate)] || "application/octet-stream",
      "Cache-Control": extname(candidate) === ".html" ? "no-cache" : "public, max-age=300",
    });
    response.end(contents);
  } catch {
    json(response, 404, { ok: false, error: "Not found." });
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (request.method === "GET" && url.pathname === "/api/bootstrap") return handleBootstrap(request, response);
  if (request.method === "POST" && url.pathname === "/api/postcode/check") return handlePostcode(request, response);
  if (request.method === "POST" && url.pathname === "/api/test-submit") return handleSubmit(request, response);
  if (request.method === "GET" || request.method === "HEAD") return serveStatic(request, response, url.pathname);
  return json(response, 405, { ok: false, error: "Method not allowed." }, { Allow: "GET, HEAD, POST" });
});

const cleanup = setInterval(() => {
  const oldest = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, session] of sessions) if (session.createdAt < oldest) sessions.delete(id);
}, 15 * 60 * 1000);
cleanup.unref();

server.listen(port, "127.0.0.1", () => {
  console.log(`Here4Homes Smart Job Brief running at http://127.0.0.1:${port}`);
  console.log(`Mode: ${providerEnabled ? "MyJobQuote test endpoint" : "credential-free local demo"}; live submissions: impossible; tracking writes: impossible`);
});

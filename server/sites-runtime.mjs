import catalogPayload from "../public/data/services.json" with { type: "json" };
import { isUkPostcode, normalisePostcode, redactPostcode } from "../public/core.js";
import { FALLBACK_OPTIONS, validateSubmission } from "./validation.mjs";

const SESSION_COOKIE = "h4h_webmcp_session";
const FINAL_COOKIE = "h4h_webmcp_final";
const SESSION_SECONDS = 2 * 60 * 60;
const PROOF_MILLISECONDS = 10 * 60 * 1000;
const services = catalogPayload.services;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const securityHeaders = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

function responseHeaders(extra = {}) {
  return {
    ...securityHeaders,
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    ...extra,
  };
}

function json(status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: responseHeaders(extraHeaders),
  });
}

function parseCookies(request) {
  const cookies = {};
  for (const part of String(request.headers.get("cookie") || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key && value) cookies[key] = value;
  }
  return cookies;
}

function bytesToBase64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function base64urlToBytes(value) {
  const base64 = String(value).replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomToken(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64url(bytes);
}

function validSession(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/u.test(value);
}

function cookieHeader(name, value, request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${secure}`;
}

function requestSession(request) {
  const session = parseCookies(request)[SESSION_COOKIE];
  return validSession(session) ? session : "";
}

function authorisedPost(request, session) {
  const expectedOrigin = new URL(request.url).origin;
  return Boolean(
    session
    && request.headers.get("origin") === expectedOrigin
    && request.headers.get("x-h4h-csrf") === session
    && request.headers.get("content-type")?.toLowerCase().startsWith("application/json"),
  );
}

async function readJsonBody(request) {
  const body = await request.text();
  if (encoder.encode(body).byteLength > 32768) throw new Error("request_too_large");
  return JSON.parse(body || "{}");
}

async function hmacKey(session) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(session),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function signPostcodeProof(session, postcode, status) {
  const data = bytesToBase64url(encoder.encode(JSON.stringify({
    session,
    postcode,
    status,
    expires: Date.now() + PROOF_MILLISECONDS,
  })));
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(session), encoder.encode(data));
  return `${data}.${bytesToBase64url(new Uint8Array(signature))}`;
}

async function verifyPostcodeProof(session, proof, postcode) {
  try {
    if (typeof proof !== "string") return { ok: false };
    const [data, signature, extra] = proof.split(".");
    if (!data || !signature || extra) return { ok: false };
    const signatureBytes = base64urlToBytes(signature);
    if (bytesToBase64url(signatureBytes) !== signature) return { ok: false };
    const validSignature = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(session),
      signatureBytes,
      encoder.encode(data),
    );
    if (!validSignature) return { ok: false };
    const payload = JSON.parse(decoder.decode(base64urlToBytes(data)));
    if (
      payload.session !== session
      || payload.postcode !== postcode
      || payload.status !== "local_demo_valid"
      || !Number.isFinite(payload.expires)
      || payload.expires < Date.now()
    ) return { ok: false };
    return { ok: true, status: payload.status };
  } catch {
    return { ok: false };
  }
}

function publicMode() {
  return {
    mode: "local_demo",
    providerConnected: false,
    liveSubmissionsPossible: false,
    trackingWritesPossible: false,
    contactIdentity: "none; the hosted demo accepts no contact fields",
  };
}

function receiptId() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `H4H-TEST-${date}-${randomToken(4).toUpperCase()}`;
}

export function bootstrapResponse(request) {
  const existing = requestSession(request);
  const session = existing || randomToken();
  const headers = existing ? {} : { "Set-Cookie": cookieHeader(SESSION_COOKIE, session, request) };
  return json(200, {
    ok: true,
    csrf: session,
    mode: publicMode(),
    options: FALLBACK_OPTIONS,
    serviceCount: services.length,
  }, headers);
}

export async function postcodeResponse(request) {
  const session = requestSession(request);
  if (!authorisedPost(request, session)) {
    return json(403, { ok: false, error: "This page session could not be verified." });
  }

  let body;
  try {
    body = await readJsonBody(request);
  } catch {
    return json(400, { ok: false, error: "The postcode request was not valid." });
  }

  const postcode = normalisePostcode(body.postcode || "");
  if (!isUkPostcode(postcode)) {
    return json(422, {
      ok: false,
      status: "invalid",
      error: "Enter a full UK postcode, for example SW1A 1AA.",
    });
  }

  const status = "local_demo_valid";
  return json(200, {
    ok: true,
    status,
    postcode,
    proof: await signPostcodeProof(session, postcode, status),
    message: "The UK format is valid. Provider availability is simulated in this credential-free competition demo.",
  });
}

export async function submitResponse(request) {
  const session = requestSession(request);
  if (!authorisedPost(request, session)) {
    return json(403, { ok: false, error: "This page session could not be verified." });
  }
  if (parseCookies(request)[FINAL_COOKIE] === session) {
    return json(409, { ok: false, error: "This test session has already produced a receipt. It will not be retried." });
  }

  let body;
  try {
    body = await readJsonBody(request);
  } catch {
    return json(400, { ok: false, error: "The shared brief could not be read." });
  }

  const postcode = normalisePostcode(body?.state?.details?.postcode || "");
  const suppliedProof = body?.state?.postcodeCheck?.proof;
  const proofResult = await verifyPostcodeProof(session, suppliedProof, postcode);
  const validated = validateSubmission(body, {
    services,
    options: FALLBACK_OPTIONS,
    verifyPostcodeProof: (proof, candidatePostcode) => (
      proof === suppliedProof && candidatePostcode === postcode ? proofResult : { ok: false }
    ),
  });
  if (!validated.ok) {
    return json(422, {
      ok: false,
      error: "The brief is not ready to submit.",
      errors: validated.errors,
      readiness: validated.readiness,
    });
  }

  const id = receiptId();
  return json(200, {
    ok: true,
    accepted: true,
    receipt: {
      id,
      outcome: "local_demo_accepted",
      mode: "Hosted competition demo",
      service: validated.service.label,
      pageUrl: validated.service.url,
      postcode: redactPostcode(validated.postcode),
      timestamp: new Date().toISOString(),
      message: "All gates passed. No external API was called and no tradespeople were contacted.",
    },
  }, { "Set-Cookie": cookieHeader(FINAL_COOKIE, session, request) });
}

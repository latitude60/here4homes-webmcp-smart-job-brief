import test from "node:test";
import assert from "node:assert/strict";
import { immutableTestPayload, ProviderTestClient, PROVIDER_BASE_URL } from "../server/provider.mjs";

const contact = { firstName: "WebMCP", lastName: "Test", email: "test@example.invalid", phone: "07000000000" };

test("provider payload is fixed to test mode and ignores browser control fields", () => {
  const payload = immutableTestPayload({
    job: "12",
    description: "A valid test description",
    budget: "3",
    start_date: "2",
    postcode: "SW1A 1AA",
    is_test: "2",
    terms_agree: "0",
    privacy_agree: "0",
    click_ref: "999",
    first_name: "Browser",
    email: "browser@example.com",
  }, contact);
  assert.equal(payload.is_test, "1");
  assert.equal(payload.terms_agree, "1");
  assert.equal(payload.privacy_agree, "1");
  assert.equal(payload.first_name, contact.firstName);
  assert.equal(payload.email, contact.email);
  assert.equal(Object.hasOwn(payload, "click_ref"), false);
});

test("test submit calls only the pinned provider endpoint with is_test=1", async () => {
  let observed;
  const fetchImpl = async (url, options) => {
    observed = { url, options, payload: Object.fromEntries(new URLSearchParams(options.body)) };
    return new Response(JSON.stringify({ success: 1 }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const client = new ProviderTestClient({ apiKey: "contained-test-key", syntheticContact: contact, fetchImpl });
  const result = await client.submitTest({ job: 7, description: "Detailed test job", budget: 2, start_date: 3, postcode: "SW1A 1AA" });
  assert.equal(result.status, "test_accepted");
  assert.equal(observed.url, `${PROVIDER_BASE_URL}/quotes/create`);
  assert.equal(observed.options.method, "POST");
  assert.equal(observed.payload.is_test, "1");
  assert.equal(observed.payload.click_ref, undefined);
});

test("an undocumented provider response is uncertain and not treated as success", async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ message: "maybe" }), { status: 409 });
  const client = new ProviderTestClient({ apiKey: "contained-test-key", syntheticContact: contact, fetchImpl });
  assert.equal((await client.submitTest({})).status, "unknown");
});

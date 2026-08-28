# Here4Homes.uk Smart Job Brief

Tell the site what needs doing in ordinary words. That one description becomes
the shared brief: the site finds the closest Here4Homes service, recognises
useful facts already supplied, and asks only optional follow-ups that could
improve the quote.

This repository is the WebMCP Challenge edition. It is deliberately test-only:

- it cannot create a live MyJobQuote lead;
- it never writes a Netvision tracking/conversion row;
- it never sends a click reference;
- it displays its mode on every screen;
- it requires one job per brief, a full UK postcode, sufficiently detailed
  instructions, timing, budget and explicit permission before test submission;
- it uses server-controlled synthetic contact details only when the optional
  local MyJobQuote test adapter is deliberately enabled.

## Live challenge demo

Open the public, credential-free build at
[here4homes-smart-job-brief.manyhands.chatgpt.site](https://here4homes-smart-job-brief.manyhands.chatgpt.site/).
It works as an ordinary human interface and exposes page-owned tools in a
compatible WebMCP browser.

## Run locally

Node.js 22 or newer is the only requirement.

```bash
npm run build:catalog
npm test
npm start
```

Open `http://localhost:4173`. Localhost is treated as a secure context by
modern browsers. WebMCP tools are available in a compatible browser and the
same journey remains fully usable by a person without an agent.

## Run the hosted competition build

The public challenge deployment uses a separate Cloudflare Worker-compatible
Vinext adapter. It serves the same browser application and reuses the same
server validation, but is permanently credential-free: it has no MyJobQuote
key, no contact identity, no production mode and no tracking client.

```bash
npm install
npm run check
npm test
npm run build
npm run start:hosted
```

The hosted APIs use same-origin and CSRF checks, a short-lived postcode proof
tied to the page session, canonical server-side service reconstruction and a
final-session cookie that blocks an accidental repeat after a receipt. The
document carries an early restrictive CSP policy; API responses additionally
carry no-store, framing, content-type and permissions security headers. Sites
controls the outer HTML response headers on its public edge.
`.openai/hosting.json`, `vite.config.ts` and `wrangler.jsonc` contain the Sites
build metadata; they contain no secrets.

## WebMCP tools

The page progressively exposes narrow tools through
`document.modelContext.registerTool(...)`:

```javascript
if (typeof document.modelContext?.registerTool === "function") {
  await document.modelContext.registerTool({
    name: "find_home_service",
    description: "Match a homeowner's plain-language request to published Here4Homes service pages.",
    inputSchema: {
      type: "object",
      properties: { request: { type: "string", minLength: 3, maxLength: 1200 } },
      required: ["request"],
      additionalProperties: false,
    },
    execute: async ({ request }) => controller.findServices(request, "provided"),
  });
}
```

The runnable implementation in [`public/webmcp.js`](public/webmcp.js) uses an
injectable `documentRef` for testing; in the browser it defaults to `document`
and registers the definitions above with a lifecycle `AbortSignal`.

1. `find_home_service` checks the homeowner's unchanged words against all
   published Here4Homes service routes and returns structured ambiguity and
   multiple-job guards.
2. `search_home_service_catalog` lets the agent make a read-only second pass
   with a concise trade or outcome phrase it derives from that description.
3. `choose_home_service` confirms only a route returned by the current match
   or the latest catalogue search. It cannot override advice-only intent,
   explicit uncertainty, a generic unresolved request or multiple jobs.
4. `draft_home_job` and `update_home_job_details` fill the visible shared
   brief while retaining field provenance and avoiding repeated questions.
5. `check_quote_readiness` explains every satisfied and missing gate.
6. `record_quote_permission` records an explicit, versioned test permission.
7. `submit_test_quote` has no form parameters and can appear only after the
   server-verifiable gates are complete.

Tools update the same visible state as the normal interface. Registration is
refreshed by lifecycle stage using `AbortController`, so a finalisation tool is
not discoverable before it is safe to use.

## Real-world routing and blind evaluation

The repository contains 400 independently written main development scenarios
inspired by public DIYnot themes, followed by four versioned hardening sets of
64, 71, 60 and 40 cases. All 635 current routing regressions pass. A separate
20-case suite verifies that an agent's concise service-intent searches recover
the routes exposed by the last evaluation. `npm test` currently runs 716
passing behavioural, integrity, server and WebMCP checks.

Five 50-case blind rounds were independently sourced, checked for fresh URLs,
sealed by SHA-256 and run once before any round-specific tuning. Their honest
first-run scores remain immutable:

| Round | Overall | Unseen | Messy | Ambiguous | Multi-job | Advice/out of scope |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 28/50 | 17/25 | 1/10 | 2/5 | 4/5 | 4/5 |
| 2 | 37/50 | 18/25 | 6/10 | 5/5 | 4/5 | 4/5 |
| 3 | 37/50 | 18/25 | 8/10 | 5/5 | 1/5 | 5/5 |
| 4 | 36/50 | 16/25 | 9/10 | 5/5 | 1/5 | 5/5 |
| 5 | 34/50 | 22/25 | 1/10 | 5/5 | 1/5 | 5/5 |

The evidence is deliberately not presented as a perfect autonomous classifier.
It shows excellent repeated safety behaviour and strong clear unseen routing,
but unstable messy-language and multi-job classification. That finding led to
the hybrid WebMCP design: the deterministic matcher remains the fast human
suggestion and safety guard, while an agent can search the complete published
catalogue semantically and select only a returned service. The website still
owns the one-job, ambiguity, postcode, detail and permission gates.

Run the `audit:*` scripts for development readbacks. Historical blind scores
come from the reports and are never replaced by later regression performance.
See [`docs/REAL_WORLD_PROMPT_TESTING.md`](docs/REAL_WORLD_PROMPT_TESTING.md)
for the complete methodology and the five `BLIND_EVALUATION*` reports in
[`docs/`](docs/) for sealed hashes, first-run results and failure analyses.

## Optional MyJobQuote test connection

The default is a self-contained demonstration that performs server-side
validation and returns a local test receipt. The public hosted build always
uses that credential-free mode. A local deployment owner can separately
connect MyJobQuote's real test endpoint using private environment variables
shown in `.env.example`.

The integration has a fixed API origin and a fixed `is_test=1` value. Browser
input cannot provide provider flags, provider credentials, contact identity,
agreement flags, tracking IDs or destinations. The API key and synthetic test
identity must stay in the hosting provider's secret store and must never be
committed.

## Challenge provenance

The production Here4Homes site and its conventional native quote experiment
predate this challenge. The WebMCP tool layer, natural-language service
routing, progressive job questions, provenance view, readiness gates and
test-only challenge server in this directory are the challenge work. See
[`docs/PREEXISTING_BASELINE.md`](docs/PREEXISTING_BASELINE.md).

Submission materials are kept with the source:

- [`docs/DEVPOST_SUBMISSION_READY.md`](docs/DEVPOST_SUBMISSION_READY.md)
- [`docs/DEMO_VIDEO_SCRIPT.md`](docs/DEMO_VIDEO_SCRIPT.md)
- [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md)

## Licence

MIT. See [`LICENSE`](LICENSE).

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
- it requires a full UK postcode, a sufficiently detailed brief, timing,
  budget and explicit permission before test submission;
- it uses server-controlled synthetic contact details when the optional real
  MyJobQuote test endpoint is enabled.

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

## WebMCP tools

The page progressively exposes narrow tools through
`document.modelContext.registerTool(...)`:

1. `find_home_service` matches the homeowner's words against all published
   Here4Homes service routes.
2. `choose_home_service` confirms one of the returned routes.
3. `draft_home_job` and `update_home_job_details` fill the visible shared
   brief while retaining field provenance and avoiding repeated questions.
4. `check_quote_readiness` explains every satisfied and missing gate.
5. `record_quote_permission` records an explicit, versioned test permission.
6. `submit_test_quote` has no form parameters and can appear only after the
   server-verifiable gates are complete.

Tools update the same visible state as the normal interface. Registration is
refreshed by lifecycle stage using `AbortController`, so a finalisation tool is
not discoverable before it is safe to use.

## Real-world routing and blind evaluation

The development regression corpus now contains 400 independently written
homeowner scenarios inspired by public DIYnot topic themes. The original
50-case set is joined by expansions of 150 and 200 cases. Together they cover
17 source sections and route against all 222 published Here4Homes services.
They include easily confused jobs across appliances, security, audio visual,
planning, home networking, carpentry, building, decorating, electrics,
flooring, gardens, plastering, plumbing, roofing, tiling, windows and broader
renovation work. Each case keeps its source URL and one or more human-reviewed
acceptable routes.

A separate, frozen 50-case blind set was not used for routing improvements.
Its one pre-tuning run scored 28/50 overall: 17/25 unseen clean routes, 1/10
messy routes, 2/5 ambiguous requests, 4/5 multi-job requests and 4/5
out-of-scope requests. That result is intentionally retained as honest evidence
of current generalisation limits rather than folded into the passing
development suite.

Run `npm run audit:expanded` and `npm run audit:second` for the two development
expansions. `npm run audit:blind` reproduces the separately reported blind
measurement. The normal `npm test` command treats all 400 development scenarios
as permanent regressions and checks the frozen blind file's integrity without
tuning against its outcome.

See [`docs/REAL_WORLD_PROMPT_TESTING.md`](docs/REAL_WORLD_PROMPT_TESTING.md)
for the methodology, baselines and browser verification, and
[`docs/BLIND_EVALUATION_2026-08-27.md`](docs/BLIND_EVALUATION_2026-08-27.md)
for the immutable first blind result and failure analysis.

## Optional MyJobQuote test connection

The default is a self-contained demonstration that performs server-side
validation and returns a local test receipt. A deployment owner can connect
MyJobQuote's real test endpoint using private environment variables shown in
`.env.example`.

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

## Licence

MIT. See [`LICENSE`](LICENSE).

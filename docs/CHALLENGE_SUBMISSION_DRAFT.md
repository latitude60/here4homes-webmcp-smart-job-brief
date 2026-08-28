# WebMCP Challenge submission draft

## Project

**Here4Homes.uk Smart Job Brief**

**Entrant:** Latitude60 Ltd

## Elevator pitch

Tell us what you need done in your own words. We’ll find the right trade, ask
only what matters and create a clear quote request—without you hunting through
pages or forms.

## Why this is a strong fit for WebMCP

Finding a tradesperson often starts with a problem, not a category. A
homeowner might say “our lawn turns to mud and we want something the dog won’t
ruin” rather than search for “artificial grass installation”. Conventional
forms expect the homeowner to translate that problem into the site’s taxonomy,
find the right page, and know what information a tradesperson needs.

Smart Job Brief starts with one ordinary-language description. From that one
field, the homeowner or agent can search all 222 published services, show the
exact destination page, recognise details already supplied, and reveal only
optional follow-ups that could improve the quote. The user can inspect and edit
the same visible state at every step.

WebMCP is important here because it gives the agent a small set of semantic,
page-owned actions instead of asking it to guess at buttons or reverse-engineer
a form. When a literal match is weak, the agent can interpret the homeowner's
meaning and perform a read-only catalogue search using a concise service-intent
phrase while the original description remains unchanged. The website then
allows only a returned service and still blocks advice questions, unresolved
uncertainty and multiple jobs. The final test tool is not discoverable until
the route, one-job rule, detailed brief, timing, budget, postcode check and
explicit permission have all passed.

## Better consumer experience

- Start with the outcome or symptom in natural language.
- Go directly to the right service instead of searching through trade pages.
- Avoid repeating facts already present in the homeowner’s description.
- See optional follow-ups only when they could genuinely improve the brief.
- See which facts were Provided, Inferred or are still Missing.
- See why an agent selected a route and change it at any time.
- Understand every gate before anything can be submitted.
- Use the journey normally or collaborate with an AI agent on the same page.
- Keep the final permission separate and explicit.

The app can also notice when one request is really two jobs and recommend two
clear briefs rather than sending one confusing request to the wrong trade.

## What people and agents can do together

Before, the homeowner had to understand the site’s taxonomy and complete a
fixed form. An agent could attempt to click and type, but it had no reliable
contract for choosing a route, knowing which details mattered or recognising
when the request was safe to finalise.

With Smart Job Brief, the agent receives the site’s own candidate routes, can
search the complete published catalogue semantically, sees currently useful
question IDs and allowed timing and budget values, and receives a
machine-readable list of readiness gates. The person sees the exact same brief
and retains control of permission. This makes the collaboration both more
capable and more legible.

The repository contains 635 passing routing regressions made from independently
written, traceable real-world themes and adversarial variants across 17 public
DIYnot sections. A separate 20-case suite shows that concise agent service
searches recover the final evaluation's revealed misses and job clauses.

Five additional hosted-boundary tests prove that the public adapter has no
provider or tracking mode, rejects missing and cross-origin sessions, validates
UK postcode input, accepts only a fully gated brief, blocks a repeated final
action, and rejects tampered or cross-session postcode proofs. The complete
suite currently contains 715 passing tests.

We also preserve five genuinely sealed 50-case evaluations, including their
hashes and every first-run failure. The untouched overall scores were 28, 37,
37, 36 and 34 out of 50. The fifth round reached 22/25 on clear unseen jobs and
again achieved 5/5 for uncertainty and 5/5 for advice controls, but it exposed
weaknesses in fresh messy wording and multi-job classification. We did not hide
that result or manufacture a perfect headline. It changed the design: WebMCP
now provides the controlled semantic recovery step, while the website keeps
deterministic authority over ambiguity, one-job separation and permission.

## How WebMCP was implemented

The page registers narrow tools with
`document.modelContext.registerTool(...)`. Tool schemas reject additional
properties and descriptions state their side effects and limits. Tools update
the ordinary page state rather than maintaining a separate agent-only form.

`find_home_service` preserves the homeowner's wording and returns structured
route, uncertainty and multi-job information. `search_home_service_catalog` is
a read-only second pass over all published routes using the agent's concise
interpretation. `choose_home_service` accepts only an ID returned by the
initial match or the latest search, records the selection reason, and rejects
agent choice when the original request is advice-only, explicitly uncertain,
generic and unresolved, or contains multiple independent jobs.

An `AbortController` refreshes the registered tool set as the journey changes.
For example, `check_home_postcode` appears only when a postcode exists, the
permission tool appears only after every other gate passes, and
`submit_test_quote` appears only when the complete brief is ready.

The server reconstructs canonical service data, validates allowed options,
re-detects independent job clauses, checks a short-lived signed postcode proof,
rejects contact details hidden in the brief and re-runs every gate. The
optional MyJobQuote adapter has a fixed API origin, a server-authored synthetic
contact identity and an immutable `is_test=1` flag.

## Safety and test mode

This competition edition cannot create a live lead. There is no live setting
and no tracking database code. The public deployment is permanently
credential-free and runs all gates in the hosted adapter without calling
MyJobQuote. The separate local server can optionally use MyJobQuote’s explicit
test endpoint. Neither mode contacts tradespeople.

The final tool takes no quote fields. It submits only the visible, reviewed
state and the server validates it again. Ambiguous provider outcomes are locked
and never retried automatically.

## Suggested under-three-minute demo

**0:00–0:18 — The human problem**

Open with: “People know what is wrong with their home, but they do not always
know the trade name, the right page or what details matter.” Show the ordinary
language box and permanent test banner.

**0:18–0:55 — Let the agent understand the outcome**

Enter: “Core-drill a neat 162-millimetre opening through our external kitchen
wall for a new extractor duct, fit the sleeve and outside grille and
weather-seal the penetration.” Show that the literal matcher is distracted by
“kitchen” and proposes Kitchen Installers. Ask the agent to use
`search_home_service_catalog` with “builder core drilling external wall
extractor opening”, then select Builders with a visible reason. The
homeowner's original words do not change. This is the moment WebMCP materially
improves the experience rather than merely filling fields.

**0:55–1:20 — Show the guardrail**

Enter a washing-machine repair plus separate hedge work. The page displays
“This is more than one job.” Even if one route is chosen manually, the visible
“One job per brief” check fails and permission remains disabled. Briefly enter
“I need plastering” to show that unresolved ambiguity also produces choices
rather than an agent guess.

**1:20–1:52 — Build together without repetition**

Use a clear artificial-lawn description. Show the exact Here4Homes page and
that drainage, existing ground and dog suitability are already recognised,
while only genuinely missing details remain optional.

**1:52–2:18 — Gates and permission**

Enter an invalid postcode and leave the field to show immediate correction,
then use a valid test postcode. Point to the seven
checks. Explain that permission is never inferred and the final tool is still
absent. Give explicit test permission and show the final tool appear.

**2:18–2:40 — Safe result**

Run the test and show the receipt: selected service, page, masked postcode,
timestamp and mode. Highlight “No live lead · No tracking row · No tradesperson
contact”.

**2:40–2:57 — Why WebMCP**

Show the tools changing by stage. Finish with: “The agent handles meaning. The
website handles rules. The homeowner sees both and keeps the final say.”

## After the competition

A production version would be a separate approved release, not a switch in
this repository. It would add authenticated contact ownership, production
consent and retention review, provider approval, monitoring and a measured
rollout alongside the existing Here4Homes journey.

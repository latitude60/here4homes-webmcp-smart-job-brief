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
field, the homeowner or agent can match any of 222 published services, show the
exact destination page, recognise details already supplied, and reveal only
optional follow-ups that could improve the quote. The user can inspect and edit
the same visible state at every step.

WebMCP is important here because it gives the agent a small set of semantic,
page-owned actions instead of asking it to guess at buttons or reverse-engineer
a form. The tools appear progressively: the final test tool is not discoverable
until the route, detailed brief, timing, budget, postcode check and explicit
permission have all passed. Optional prompts can improve a brief but do not
become artificial blockers when the homeowner has already explained the job.

## Better consumer experience

- Start with the outcome or symptom in natural language.
- Go directly to the right service instead of searching through trade pages.
- Avoid repeating facts already present in the homeowner’s description.
- See optional follow-ups only when they could genuinely improve the brief.
- See which facts were Provided, Inferred or are still Missing.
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

With Smart Job Brief, the agent receives the site’s own candidate routes,
currently useful question IDs, allowed timing and budget values, and a
machine-readable list of readiness gates. The person sees the exact same brief
and retains control of permission. This makes the collaboration both more
capable and more legible.

The matcher is exercised against a 400-case development regression corpus made
from independently written, traceable real-world themes across 17 public
DIYnot sections. It covers security, appliances, audio visual, planning, home
networking, carpentry, fencing, gardens, plastering, plumbing, roofs, windows,
building, tiling, electrics, decorating, floors and lofts. The first 150-case
expansion began at 79 acceptable routes and now reaches 150; the new 200-case
expansion began at 98 and now reaches 200. Both also check route confidence,
canonical URLs, description readiness and optional follow-ups.

To avoid presenting tuned regression performance as unseen performance, the
first separate 50-case blind set was frozen only after that work finished. Its
first run scored 28/50. Once revealed, those failures became a transparent
64-case hardening programme with new adversarial variants; that development set
moved from 11/64 to 64/64.

A second untouched 50-case set was then sourced, checked for zero overlap,
hashed and run once without post-result tuning. It scored 37/50 overall: 18/25
unseen routes, 6/10 messy routes, 5/5 ambiguous requests, 4/5 multi-job requests
and 4/5 out-of-scope questions. The public repository preserves both rounds,
their hashes and every failure. This is useful evidence of genuine progress—
especially the perfect ambiguity sample—without pretending that 74% is already
enough for unrestricted production autonomy.

## How WebMCP was implemented

The page registers narrow tools with
`document.modelContext.registerTool(...)`. Tool schemas reject additional
properties and descriptions state their side effects and limits. Tools update
the ordinary page state rather than maintaining a separate agent-only form.

An `AbortController` refreshes the registered tool set as the journey changes.
For example, `check_home_postcode` appears only when a postcode exists, the
permission tool appears only after every other gate passes, and
`submit_test_quote` appears only when the complete brief is ready.

The server reconstructs canonical service data, validates allowed options,
checks a short-lived signed postcode proof, rejects contact details hidden in
the brief and re-runs every gate. The optional MyJobQuote adapter has a fixed
API origin, a server-authored synthetic contact identity and an immutable
`is_test=1` flag.

## Safety and test mode

This competition edition cannot create a live lead. There is no live setting
and no tracking database code. The default public demo runs all gates locally;
the deployed competition version can optionally use MyJobQuote’s test endpoint.
Neither mode contacts tradespeople.

The final tool takes no quote fields. It submits only the visible, reviewed
state and the server validates it again. Ambiguous provider outcomes are locked
and never retried automatically.

## Suggested under-three-minute demo

**0:00–0:18 — The human problem**

Open with: “People know what is wrong with their home, but they do not always
know the trade name, the right page or what details matter.” Show the ordinary
language box and permanent test banner.

**0:18–0:42 — Route without jargon**

Ask the agent: “Our lawn turns muddy and we want something safe for the dog.”
Call `find_home_service`, then show Artificial Grass as the top match and the
exact Here4Homes URL. Briefly enter “I need plastering” to show that ambiguity
produces choices rather than a guess.

**0:42–1:28 — Build together without repetition**

Paste a natural description asking for two old side gates to be removed and
new gates fitted in different positions beside a low wall. Show the route
appear automatically as Fencing Companies. Point out that removal, location
and the nearby wall are recognised from the description, while dimensions and
material remain clearly optional. No generic lawn or garden-maintenance
questions appear.

**1:28–1:55 — Gates and permission**

Enter a test postcode and call `check_home_postcode`. Point to the six core
checks. Explain that permission is never inferred and the final tool is still
absent. Give explicit test permission and show the final tool appear.

**1:55–2:25 — Safe result**

Run the test and show the receipt: selected service, page, masked postcode,
timestamp and mode. Highlight “No live lead · No tracking row · No tradesperson
contact”.

**2:25–2:48 — Why WebMCP**

Show the tools changing by stage. Finish with: “The agent does more than fill a
form. It helps a person find the right path and create a brief a tradesperson
can actually understand—while the website keeps the rules and the person keeps
the final say.”

## After the competition

A production version would be a separate approved release, not a switch in
this repository. It would add authenticated contact ownership, production
consent and retention review, provider approval, monitoring and a measured
rollout alongside the existing Here4Homes journey.

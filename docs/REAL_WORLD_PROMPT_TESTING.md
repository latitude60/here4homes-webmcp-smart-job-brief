# Real-world prompt testing

Verification date: 27 August 2026

## Purpose

The first prototype could route a few polished examples, but a broad taxonomy
fallback produced irrelevant follow-up questions. A fencing request, for
example, reached the right Fencing Companies page and then asked about generic
garden work, garden size and garden condition.

This programme tests the two parts together:

1. Does an ordinary homeowner description reach an acceptable published page?
2. Does the page reuse facts already supplied and reveal only helpful optional
   prompts?

It now deliberately separates a development regression corpus from an
untouched blind evaluation. That distinction matters: once a failure informs a
matcher change, the case is valuable regression evidence but is no longer an
unbiased measure of generalisation.

## Source and copyright approach

The scenarios use public topic titles and themes from DIYnot rather than
invented trade-keyword lists. Across the two expansions, the source material
covers Security and communications, Appliances, Audio visual, Building
regulations and planning, Building, Decorating, Electrics, Floors/Stairs/Lofts,
Garden, General DIY, Home automation, Plastering and rendering, Plumbing and
heating, Roofing and guttering, Tiling, Windows and doors, and Woodwork.

Every stored prompt is newly written, quote-style and deliberately paraphrased.
Full forum posts, member names, images and personal details are not copied. Each
non-synthetic case keeps the canonical topic URL for traceability. A bounded
collector reads only public forum-index links, waits between requests and
stores no account or member data.

## Development corpus: 400 cases

`test/real-world-prompts.json` contains the original 50 cases across garden and
fencing, plastering, plumbing, roofing, windows, building, tiling, electrics,
decorating, floors and lofts, bathrooms and kitchens, and security.

`test/expanded-real-world-prompts.jsonl` adds 150 cases, ten from each of 15
source categories. They include less polished and easily confused jobs:
appliance faults versus plumbing, room names versus the actual trade, loft
boarding versus conversion, alarm repair, home networking, locks, carpentry,
roof junctions, floor preparation and coordinated renovation.

`test/second-expansion-prompts.jsonl` adds 200 fresh cases from 17 sections. It
contains 12 cases in each of the first 13 sections and 11 in each of Roofing
and guttering, Tiling, Windows and doors, and Woodwork. All 200 source URLs are
unique and none overlaps the earlier development corpus.

Every development case specifies one or more human-reviewed acceptable
Here4Homes service IDs. The test requires the first route to be acceptable, the
description to be sufficient to start a brief, the route to be confident enough
for progressive disclosure, all candidate URLs to be canonical and all
follow-up prompts to remain optional.

## Development baselines and results

The frozen baselines were recorded before corrections informed by each set:

| Set | Before improvement | Current regression result |
| --- | ---: | ---: |
| Original 50 | 21/50 acceptable first routes | 50/50 |
| First expansion | 79/150 acceptable first routes | 150/150 |
| Second expansion | 98/200 acceptable first routes; 138/200 confident | 200/200 acceptable and confident |

The first expansion exposed two ranking problems: a broad route could receive
duplicate credit from identical ID and label text, and several synonymous
aliases could stack their scores. The matcher now counts broad text once and
uses the single strongest alias.

The second expansion broadened reusable natural-language signals for audio and
visual work, architecture and planning, roof construction and repair,
structural carpentry and floor joists, smart-home and networking work,
electrical work, painting, plastering and specialist service routes. Longer
specific phrases can now narrowly beat short generic signals without allowing
multiple aliases to stack. The changes are data-driven service overrides,
rather than 200 prompt-specific exceptions.

Trade-specific optional questions now cover alarms, CCTV, appliances, audio
visual, planning, home networks, decorating, flooring, heating, roofing,
tiling, windows, carpentry, handyman work, locksmiths, loft conversions,
drainage, kitchens and other specialist routes. Every description is checked
for facts that already answer a prompt before it is shown, no more than three
unresolved prompts are exposed, and none of the 350 expansion cases falls back
to the original generic size/condition/access trio.

## Focused hardening after the first blind round

After the first blind result had been recorded, its 22 failures were explicitly
reclassified as development material. They were combined with 42 newly written
adversarial variants covering informal British wording, ambiguity, multi-job
requests and advice-only questions. This 64-case hardening corpus was frozen at
an 11/64 pre-improvement baseline and now passes 64/64.

The improvements are general rather than prompt-ID exceptions. They include a
small transparent normalisation map for common colloquial spellings, explicit
uncertainty groups, advice-only detection, independent-action checks for
multi-job separators, and reusable service aliases and question sets. The old
50-case blind file now scores 48/50: all 22 original failures pass, while the
conservative independent-action safeguard no longer recognises two previously
passing synthetic multi-job forms. That readback is regression evidence only;
it does not replace the immutable first-run 28/50.

## First frozen blind evaluation: 50 cases

Only after development tuning finished, a separate 50-case set was created:

- 25 detailed jobs based on unused themes;
- 10 detailed but misspelled or colloquial jobs;
- 5 descriptions that should remain ambiguous;
- 5 synthetic two-trade requests;
- 5 advice-only or otherwise out-of-scope requests.

The set was frozen at SHA-256
`cda82808b54766c515fa63a1a30ca434049b46265348bb547392f08cc42bc5cd`
and run once before any blind-informed tuning. The first result was 28/50:

| Cohort | Passed | Total |
| --- | ---: | ---: |
| Unseen route | 17 | 25 |
| Messy route | 1 | 10 |
| Ambiguous | 2 | 5 |
| Multi-job | 4 | 5 |
| Out of scope | 4 | 5 |

The result shows that clean unseen jobs, multi-job requests and obvious
out-of-scope requests were substantially stronger than colloquial wording and
uncertainty calibration. The exact cohort definition and all 22 failures remain
recorded in `docs/BLIND_EVALUATION_2026-08-27.md`.

## Second frozen blind evaluation: 50 cases

After the focused hardening work and browser verification were complete, a new
set was written without invoking the matcher. It contains the same 25/10/5/5/5
cohort split. Forty-five cases are independently written from unused DIYnot
page-3 topic themes and five are synthetic multi-job requests. All 45 public
source URLs are unique and none overlaps any earlier development or blind
corpus.

The set was frozen at SHA-256
`125a9226762ca07b9d8f87c21713b6962a0d62c134bbbcf801a37d101bb8fa57`
and run once. No matcher or expectation was changed after the result:

| Cohort | Passed | Total |
| --- | ---: | ---: |
| Unseen route | 18 | 25 |
| Messy route | 6 | 10 |
| Ambiguous | 5 | 5 |
| Multi-job | 4 | 5 |
| Out of scope | 4 | 5 |
| **Overall** | **37** | **50** |

The 74% overall result is below the predeclared 80% target. It nevertheless
shows substantial genuine progress: messy routes improved from 1/10 to 6/10,
and explicit ambiguity improved from 2/5 to 5/5. The 13 untouched failures are
recorded in `docs/BLIND_EVALUATION_ROUND_2_2026-08-27.md`; they remain future
development material and were not tuned in this cycle.

## Browser and WebMCP verification

A live-browser matrix exercised one representative journey from each of the
first expansion's 15 source categories through the actual single-field
interface. These included appliance repair, structural building work, cupboard
painting, electric-cooker installation, loft conversion, rainwater harvesting,
a wired home network, lime rendering, heating controls, vertical roof tiling,
exterior porcelain tiling, lock fitting, alcove shelving and whole-floor
refurbishment. All 15:

- revealed the expected route after the description check;
- kept exactly one canonical description field;
- showed the details panel progressively;
- omitted questions whose facts were already covered;
- kept remaining prompts optional.

That review found three conversations whose route was right but whose remaining
prompt was too generic. Electric-cooker work now asks about an old appliance
needing disconnection, rainwater harvesting asks where water should be
collected from, and broad internal refurbishment asks whether the property will
be occupied.

After the second expansion, six further live journeys sampled newly broadened
families: television installation, a party-wall assessment, kitchen-floor
preparation, a central smart-home system, slipped natural slates and a loose
wall-mounted table. They resolved respectively to Sound & Audio Visual,
Surveyor, Flooring, Digital Home Network, Slate & Tiled Roofers and Handymen.
Each showed its canonical Here4Homes URL, five stage-appropriate tools and no
generic size/condition/access prompt.

The detailed gate example now routes to `fencing-and-gates`, recognises removal
or relocation and the nearby wall, and asks only for missing dimensions and
material/style. Generic lawn and garden-maintenance questions no longer appear.
The outdoor-steps example routes to `step-installation`, with Builders,
Bricklayers and Brick & Block Paving as plausible alternatives. A separate
regression ensures that steps mentioned only as access to an artificial-lawn
job do not take over the route.

The compatible browser exposes one WebMCP tool on the empty first stage and
five after a route is selected, matching the progressive discovery model. A
fresh empty-page check after the second expansion reconfirmed that the Shape
panel is absent and only `find_home_service` is discoverable initially.

The hardening browser pass then exercised a colloquial concealed-cistern fault,
cast-iron furniture repair, an explicitly uncertain crack, a builder-deposit
advice question and a chimney-plus-kitchen two-job request. It caught one real
integration defect that unit tests alone did not make visible: the page was
still auto-selecting the kitchen route for the two-job request. Multi-job
results now deliberately withhold a suggested route, keep the Shape panel
closed and expose only the two route-resolution tools. The refreshed browser
showed Leadwork and Bespoke Kitchen Furniture as separate choices with the
warning visible to the homeowner.

## Automated scope and limits

The suite also verifies invalid and valid UK postcode handling, server
reconstruction of canonical routes, provider test-only boundaries, permission
sequencing and staged WebMCP discovery. It currently contains 496 passing tests.
The 400 main scenarios and 64 focused hardening cases are behavioural
regressions; each 50-case blind file has an integrity-only test, so an untouched
failure is never made a requirement merely to turn the suite green.

This is not a claim that every way of describing 222 services is solved. The
round-two blind result explicitly shows remaining limits. In a future
development cycle, its 13 failures can become versioned regressions, but a new
untouched blind set must then be created before measuring again.

# Real-world prompt testing

Verification date: 27 August 2026

## Purpose

The first prototype could route a few polished examples, but a broad taxonomy
fallback produced irrelevant follow-up questions. A fencing request, for
example, was sent to the correct Fencing Companies page and then asked about
generic garden work, garden size and garden condition.

This test programme checks the two parts together:

1. Does an ordinary homeowner description reach the right published page?
2. Does the page reuse facts already present and reveal only helpful optional
   prompts?

## Source and copyright approach

The scenarios use public topic themes from DIYnot rather than invented trade
keywords. The expanded source set covers Security, Appliances, Building,
Decorating, Electrics, Floors/Stairs/Lofts, Garden, Home Automation,
Plastering and Rendering, Plumbing and Central Heating, Roofing and Guttering,
Tiling, Windows and Doors, Woodwork and Carpentry, and General DIY. The
side-gate example also retains the supplied thread URL.

Every stored prompt is newly written and deliberately paraphrased. Full forum
posts, member names, images and personal details are not copied. Every case
retains a source URL for traceability.

## Corpus

The permanent corpus contains 200 scenarios. The original
`test/real-world-prompts.json` contains 50 cases across 12 broad groups:

- garden and fencing;
- plastering and rendering;
- plumbing and heating;
- roofing and guttering;
- windows and doors;
- building;
- tiling;
- electrics;
- decorating;
- floors, stairs and lofts;
- bathrooms and kitchens;
- home security.

`test/expanded-real-world-prompts.jsonl` adds 150 cases, ten from each of 15
source categories. They deliberately include less polished language and more
easily confused jobs: appliance faults versus plumbing, room names versus the
actual trade, loft boarding versus conversion, alarm repair, home networking,
locks, carpentry, roof junctions, floor preparation and coordinated
renovation.

Each case specifies one or more acceptable Here4Homes service IDs. The test
requires the first route to be acceptable, the description to be sufficient to
start a brief, the route to be confident enough for progressive disclosure and
all follow-up prompts to remain optional.

## Results

Before the routing expansion, 21 of 50 cases reached an acceptable first route.
After the data-driven aliases and matcher corrections, 50 of 50 pass.

The frozen 150-case expansion initially reached 79 acceptable first routes.
Its failures exposed two general ranking problems: a broad route could receive
duplicate credit from identical ID and label text, and several synonymous
aliases could stack their scores. The matcher now counts broad text once and
uses the single strongest alias. Reusable natural-language signals and
trade-specific optional questions were then added. The unchanged expansion now
reaches 150 of 150 acceptable first routes, and all 150 are confident enough
for progressive disclosure.

Follow-up prompts were also reviewed by unique route/question combination.
Trade-specific optional sets now cover alarms, CCTV, appliances, home
networks, decorating, flooring, heating, roofing, tiling, windows, carpentry,
handyman work, locksmiths, loft conversions, drainage and kitchens. Every
description is checked for facts that already answer a prompt before it is
shown, no more than three unresolved prompts are exposed, and none of the 150
expanded scenarios falls back to the original generic size/condition/access
question trio.

A separate live-browser matrix exercised one representative journey from each
of the 15 source categories through the actual single-field interface. These
included appliance repair, structural building work, cupboard painting,
electric-cooker installation, loft conversion, rainwater harvesting, a wired
home network, lime rendering, heating controls, vertical roof tiling, exterior
porcelain tiling, lock fitting, alcove shelving and whole-floor refurbishment.
All 15:

- revealed the expected route after the description check;
- kept exactly one canonical description field;
- showed the details panel progressively;
- omitted questions whose facts were already covered;
- kept remaining prompts optional.

That browser review found three conversations whose route was right but whose
remaining prompt was still too generic. Electric-cooker work now asks about an
old appliance needing disconnection, rainwater harvesting asks where the water
should be collected from, and a broad internal refurbishment asks whether the
property will be occupied. In each example the other trade-specific facts were
already present in the description and were therefore not asked again.

The compatible browser also exposed one WebMCP tool on the empty first stage
and five tools after a route was selected, matching the intended progressive
discovery model.

The detailed gate example now routes to `fencing-and-gates`, recognises removal
or relocation and the nearby wall, and asks only for missing dimensions and
material/style when those facts are absent. Generic lawn and garden-maintenance
questions no longer appear.

A subsequent live homeowner example about loose concrete slabs and failing
mortar on dangerous front steps exposed another useful edge case. It now routes
directly to the published `step-installation` page. If the homeowner opens the
alternatives, the other three choices are Builders, Bricklayers and Brick &
Block Paving rather than unrelated bathroom, roofing or lawn services. A
separate regression ensures that steps mentioned only as access to an
artificial-lawn job do not take over the route.

The automated suite also verifies invalid and valid UK postcode handling,
server reconstruction of canonical routes, provider test-only boundaries,
permission sequencing and staged WebMCP discovery. The full suite currently
contains 224 passing tests.

## Limits and next expansion

This is a deliberately finite regression corpus, not a claim that every way of
describing 222 services is solved. Passing cases are partly the result of
improvements informed by this frozen dataset, so separate unseen and adversarial
sets remain important. The corpus should grow with new anonymised examples,
especially misspellings, very short descriptions, advice-only questions,
multi-job requests and terms that can mean different trades. A failing
real-world example should be recorded before its routing rule is changed.

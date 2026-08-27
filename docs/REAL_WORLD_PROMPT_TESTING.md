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
keywords. The source set includes its forum index and the Garden, Plastering
and Rendering, Plumbing and Central Heating, Roofing and Guttering, Windows
and Doors, Building, Tiling, Electrics, Decorating, and Floors/Stairs/Lofts
areas. The side-gate example also retains the supplied thread URL.

Every stored prompt is newly written and deliberately paraphrased. Full forum
posts, member names, images and personal details are not copied. Every case
retains a source URL for traceability.

## Corpus

`test/real-world-prompts.json` contains 50 scenarios across 12 broad groups:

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

Each case specifies one or more acceptable Here4Homes service IDs. The test
requires the first route to be acceptable, the description to be sufficient to
start a brief, the route to be confident enough for progressive disclosure and
all follow-up prompts to remain optional.

## Results

Before the routing expansion, 21 of 50 cases reached an acceptable first route.
After the data-driven aliases and matcher corrections, 50 of 50 pass.

A separate live-browser matrix exercised 12 representative trades through the
actual single-field interface. All 12:

- revealed the expected route after the typing pause;
- kept exactly one canonical description field;
- showed the details panel progressively;
- omitted questions whose facts were already covered;
- kept remaining prompts optional.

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
contains 72 passing tests.

## Limits and next expansion

This is a deliberately finite regression corpus, not a claim that every way of
describing 222 services is solved. It should grow with new anonymised examples,
especially misspellings, very short descriptions, multi-job requests and terms
that can mean different trades. A failing real-world example should be added to
the corpus before its routing rule is changed.

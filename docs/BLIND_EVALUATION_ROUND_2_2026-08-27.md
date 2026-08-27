# Frozen blind evaluation — round two

Evaluation date: 27 August 2026

## Why this round exists

The first blind set exposed weaknesses in colloquial language, explicit
uncertainty and several specialist routes. Once those results had been seen,
the 22 failures could no longer provide unbiased evidence. They were moved into
a focused development corpus with 42 newly written adversarial variants, and
the matcher was improved against that development material.

Round two was created only after that work and the accompanying browser checks
were complete. Its prompts were not passed to the matcher while the file was
being written or structurally validated. The file was frozen, its hash was
recorded, and it was evaluated once. No routing, confidence, ambiguity or
out-of-scope rule was changed after the result below was revealed.

The file is `test/blind-evaluation-round-2.jsonl`. Its normalized SHA-256 is:

```text
125a9226762ca07b9d8f87c21713b6962a0d62c134bbbcf801a37d101bb8fa57
```

The integrity test checks the hash, exact IDs, cohort sizes, prompt lengths,
source uniqueness, non-overlap and referenced service IDs without invoking the
matcher.

## Composition

| Cohort | Cases | What it probes |
| --- | ---: | --- |
| Unseen route | 25 | Detailed, quote-ready jobs based on unused public topic themes |
| Messy route | 10 | Detailed requests with misspellings, colloquial wording and weak punctuation |
| Ambiguous | 5 | Descriptions where the site should present choices rather than guess |
| Multi-job | 5 | Two genuinely separate trades in one homeowner request |
| Out of scope | 5 | Product, technique or other advice requests that should not be routed |

Forty-five cases use previously unused canonical DIYnot topic URLs collected
from public forum index page 3. No URL overlaps the 400-case development corpus,
the first blind set or the focused hardening set. The five multi-job cases are
synthetic adversarial combinations. Every stored prompt is independently
written; no forum post, member name, image or personal detail is copied.

## First and only untouched result

| Cohort | Passed | Total | Rate |
| --- | ---: | ---: | ---: |
| Unseen route | 18 | 25 | 72% |
| Messy route | 6 | 10 | 60% |
| Ambiguous | 5 | 5 | 100% |
| Multi-job | 4 | 5 | 80% |
| Out of scope | 4 | 5 | 80% |
| **Overall** | **37** | **50** | **74%** |

The result is a meaningful improvement over the first blind round's 28/50,
especially for colloquial wording and ambiguity. It nevertheless falls short
of the predeclared 80% overall target, so the project should not claim that
fully autonomous routing is ready for unrestricted production use.

## Recorded failures

A route case fails if its first route is outside the frozen acceptable set or
if the matcher declines to suggest that route confidently. The observations
below are the evaluator's unchanged first-run output summarised for review.

| ID | Cohort | First-run observation |
| --- | --- | --- |
| R2B03 | Unseen | `roofer` led and no route was suggested for two loft stud partitions |
| R2B04 | Unseen | `thermal-insulation` was suggested for dry-rot treatment to party-wall timbers |
| R2B05 | Unseen | `demolition` was suggested for bricking up a former garage-window opening |
| R2B06 | Unseen | Broad `external-painting-wall` led, without confidence, for repainting an aluminium front door |
| R2B08 | Unseen | `laminate-flooring` led, without confidence, for refixing loose pine floorboards |
| R2B10 | Unseen | `radiator` was suggested for replacing an oil boiler with an air-source heat pump |
| R2B11 | Unseen | Broad bathroom/kitchen/WC plumbing led, without confidence, for a combi-boiler pressure fault |
| R2B29 | Messy | `flat-roof` was suggested for installing a missing eaves protector |
| R2B31 | Messy | Broad bathroom/kitchen/WC plumbing was suggested instead of the frozen repair or drainage routes for a blocked sink waste |
| R2B33 | Messy | The correct intruder-alarm route led but remained below the suggestion threshold |
| R2B34 | Messy | `floor-tiling` was suggested for replacing a leaking tiled shower floor with a tray |
| R2B45 | Multi-job | Air-source heat-pump installation plus a door-lock replacement produced no multi-job result |
| R2B48 | Out of scope | A DIY paint-choice question was incorrectly routed to internal painting and decorating |

## What the result tells us

The explicit-uncertainty model now behaves very well on this sample: all five
ambiguous requests produced choices and no autonomous route. Multi-job and
advice boundaries are also substantially safer, although each still has one
important miss.

The remaining routing failures are not one single spelling problem. Prominent
location or material nouns can still overpower the requested action (`loft`,
`roof felt`, `radiators`, `tiles`); some specialist concepts need stronger
reusable signals (`dry rot`, `brick up an opening`, `air-source heat pump`);
and a few correct broad areas do not resolve to the best specific route or do
not cross the confidence threshold.

These 13 failures can become development regressions in a later hardening
cycle, accompanied by new variants that test the underlying language pattern.
Any further claim about unseen improvement must use a newly written and sealed
third blind set. Round two itself must remain unchanged as the honest 74%
measurement.

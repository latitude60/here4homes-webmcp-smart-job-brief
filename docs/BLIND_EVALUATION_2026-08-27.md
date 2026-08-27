# Frozen blind evaluation

Evaluation date: 27 August 2026

## Why this set exists

The 400-case development corpus is intentionally a regression suite: its
failures informed general matcher and question improvements. It is therefore
not an unbiased measure of how the matcher handles genuinely unseen wording.

This separate 50-case set was written and human-labelled only after the second
200-case development expansion was complete. It was then frozen and evaluated
once. No routing, confidence or question rules were changed after seeing the
result recorded here.

The file is `test/blind-evaluation-prompts.jsonl`. Its normalized SHA-256 is:

```text
cda82808b54766c515fa63a1a30ca434049b46265348bb547392f08cc42bc5cd
```

The permanent integrity test checks that hash, the 50 IDs, cohort sizes, source
format and referenced service IDs without evaluating matcher behaviour.

## Composition

| Cohort | Cases | What it probes |
| --- | ---: | --- |
| Unseen route | 25 | Detailed, quote-ready jobs based on unused public topic themes |
| Messy route | 10 | Detailed requests with misspellings, colloquial wording and weak punctuation |
| Ambiguous | 5 | Descriptions where the site should present choices rather than guess |
| Multi-job | 5 | Two genuinely separate trades in one homeowner request |
| Out of scope | 5 | Advice, consumer-contract or non-home-service requests that should not be routed |

The first 40 cases and the five out-of-scope cases retain unused canonical
DIYnot topic URLs. The multi-job cases are synthetic adversarial combinations.
Every prompt is original quote-style wording; no forum post, username or
personal detail is copied.

## First and only pre-tuning result

| Cohort | Passed | Total | Rate |
| --- | ---: | ---: | ---: |
| Unseen route | 17 | 25 | 68% |
| Messy route | 1 | 10 | 10% |
| Ambiguous | 2 | 5 | 40% |
| Multi-job | 4 | 5 | 80% |
| Out of scope | 4 | 5 | 80% |
| **Overall** | **28** | **50** | **56%** |

This result is deliberately preserved even though it is much lower than the
development regression score. It is the more useful indication of where the
current matcher still needs work.

## Recorded failures

The evaluator's exact first-run observations are summarised below. A route case
also fails if the first route is acceptable but the matcher is not confident
enough to reveal it progressively.

| ID | Cohort | First-run observation |
| --- | --- | --- |
| B05 | Unseen | `external-painting-windows-and-door` selected for making good internal door reveals |
| B07 | Unseen | `floor-sanding-and-finishing` selected for closing pipe gaps in floorboards |
| B10 | Unseen | `fencing-and-gates` selected for replacing retaining sleepers |
| B11 | Unseen | `appliance-installation` led and no route was confidently suggested for a cat flap |
| B13 | Unseen | `builder` led and no route was confidently suggested for an automated Velux repair |
| B20 | Unseen | The correct alarm route led but remained below the progressive confidence threshold |
| B23 | Unseen | `step-installation` selected for cast-iron garden furniture repair |
| B24 | Unseen | `conservatory` selected for exterior window cleaning above a conservatory |
| B26 | Messy | The correct alarm route led but remained below the confidence threshold |
| B27 | Messy | `builder` led for hairline external-render cracks and no route was suggested |
| B28 | Messy | `bathroom-repair` led for refitting a shower rail, but remained below confidence |
| B29 | Messy | Broad `builder` selected for a damaged uPVC door sill/step |
| B30 | Messy | Broad `plumber` selected for a concealed-cistern repair |
| B31 | Messy | `internal-painting-and-decorating` led for defective coving and remained below confidence |
| B33 | Messy | Broad `builder` led for changing uPVC door lock furniture and remained below confidence |
| B34 | Messy | `lock-fitting` selected for replacement fitted-wardrobe sliding doors |
| B35 | Messy | `domestic-house-cleaning` selected for stained grout and failed joints |
| B36 | Ambiguous | The matcher confidently chose plaster skimming instead of asking the user to clarify |
| B37 | Ambiguous | The matcher confidently chose thermal insulation instead of asking about the wall/change |
| B40 | Ambiguous | The matcher confidently chose complete bathroom refurbishment instead of clarifying scope |
| B43 | Multi-job | Chimney flashing plus kitchen-cupboard hinges produced no multi-job detection |
| B49 | Out of scope | A question about paying a builder up front was incorrectly routed to `builder` |

## What the result tells us

The strongest current behaviour is clean unseen jobs, multi-job detection and
rejecting obvious non-service requests. The largest weakness is not simply
spelling correction: colloquial descriptions often match the right broad area
but do not cross the confidence threshold, while a few prominent nouns still
overpower the actual requested action. Three ambiguous prompts also show that
confidence calibration needs an explicit uncertainty model rather than more
aliases alone.

The next development cycle should turn these blind failures into a new,
versioned regression set and create another untouched blind set before
measuring again. They were intentionally not used for tuning in this cycle.

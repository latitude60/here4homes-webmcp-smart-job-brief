# Frozen blind evaluation — round five

Evaluation date: 27 August 2026

## Protocol

Round five was created only after round four's revealed patterns had been moved
into a separate 40-case development corpus. The matcher introduced a distinct
high-confidence signal layer so narrow action-object phrases could outweigh
incidental room or location words without adding their loose tokens to other
services. The round-four development corpus improved from a frozen 8/40
baseline to 40/40, and every older regression suite returned to 100%.

The 50 round-five prompts were not passed to the matcher during writing or
structural validation. The file was frozen, its hash was announced, its source
freshness and structure were verified, and the evaluator was run once. No
matcher change was made before the result below was recorded.

The sealed file is `test/blind-evaluation-round-5.jsonl`. Its normalized
SHA-256 is:

~~~text
54bfee6bdf469217ccf0d21df9856a7ef353ebfdc675085df9a83549244b77a7
~~~

## Composition and source integrity

| Cohort | Cases |
| --- | ---: |
| Unseen route | 25 |
| Messy route | 10 |
| Ambiguous | 5 |
| Multi-job | 5 |
| Out of scope | 5 |

Forty-five cases use unique DIYnot topic URLs collected from public forum index
page 6. None overlaps an earlier blind or development corpus. The five
multi-job cases are synthetic adversarial combinations. The prompts are
independently written from public topic themes and contain no copied posts,
usernames, images or personal information.

## Predeclared success bar

- At least 85% overall.
- Ambiguity: 5/5.
- Multi-job: at least 4/5.
- Out of scope: at least 4/5.

## First and only untouched result

| Cohort | Passed | Total | Rate |
| --- | ---: | ---: | ---: |
| Unseen route | 22 | 25 | 88% |
| Messy route | 1 | 10 | 10% |
| Ambiguous | 5 | 5 | 100% |
| Multi-job | 1 | 5 | 20% |
| Out of scope | 5 | 5 | 100% |
| **Overall** | **34** | **50** | **68%** |

Round five misses both the overall and multi-job thresholds. It is strong on
clear unseen single jobs and repeatedly perfect on explicit uncertainty and
DIY/advice controls, but it does not support unrestricted autonomous lexical
routing in production.

## Recorded failures

| ID | Cohort | First-run observation |
| --- | --- | --- |
| R5B11 | Unseen | a boundary hedge was routed to fencing rather than garden maintenance |
| R5B13 | Unseen | a kitchen extractor core opening was routed to kitchen installation rather than the physical wall work |
| R5B14 | Unseen | bricklaying led for bay-window damp but the close alternatives prevented a confident route |
| R5B26 | Messy | plaster skimming overrode the requested preparation and repainting of flaking walls |
| R5B28 | Messy | window draught repair was misread as domestic cleaning |
| R5B29 | Messy | a mystery outside drain was routed to broad plumbing maintenance |
| R5B30 | Messy | levelling, boarding and skimming a sagging ceiling was routed to decorating |
| R5B31 | Messy | the acceptable glazing route led but remained below confidence |
| R5B32 | Messy | a new hidden television power socket was routed to aerial networking |
| R5B33 | Messy | raised beds on a gravel base were routed to fencing because the fence was only a location |
| R5B34 | Messy | bath resurfacing was routed to complete bathroom refurbishment and remained below confidence |
| R5B35 | Messy | the correct access-control route led but remained below confidence |
| R5B42 | Multi-job | washing-machine repair plus hedge work did not produce two routes |
| R5B43 | Multi-job | moving a radiator plus replacing ridge tiles did not produce two routes |
| R5B44 | Multi-job | the jobs were separated, but bath resurfacing resolved to decorative metalwork |
| R5B45 | Multi-job | Velux repair plus a separate extractor core opening did not produce two routes |

## Decision from the evidence

The high-confidence signal layer fixed the fourth development set without
contaminating earlier suites, but round five shows that a larger lexical rule
base is still not the right production boundary. Natural-language agents are
already capable of interpreting intent such as “hedge maintenance”, “install a
power socket” or “two separate jobs”; the website should not force that
semantic work back through an ever-growing keyword table.

The recommended design is hybrid:

1. Keep deterministic website gates for explicit ambiguity, multiple-job
   separation, detailed scope, valid postcode, test availability and explicit
   permission.
2. Let the WebMCP agent search the complete published service catalogue using
   a concise service-intent phrase it derives from the homeowner's unchanged
   description.
3. Permit selection only from a service returned by that catalogue search,
   keep the chosen route visible and changeable, and block agent selection when
   the deterministic request guard identifies ambiguity, advice-only intent or
   multiple jobs.
4. Retain the lexical matcher as the fast human-interface suggestion and as a
   fallback, not as the sole production semantic authority.

This makes the limitation part of the WebMCP story rather than hiding it: the
agent and homeowner collaborate on meaning, while the site owns validation,
permissions and the irreversible boundary.

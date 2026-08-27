# Real-world prompt testing

Verification date: 27 August 2026

## Purpose

The first prototype could route polished examples, but a broad taxonomy
fallback produced irrelevant questions and room or location words could beat
the work actually requested. The test programme therefore checks the whole
consumer journey:

1. Does ordinary homeowner wording reach an acceptable published service?
2. Does explicit uncertainty stop for a choice rather than being guessed?
3. Are separate jobs kept out of one quote brief?
4. Are DIY, shopping and advice questions kept out of the quote journey?
5. Does the page reuse facts already supplied and reveal only useful optional
   follow-ups?
6. Can a WebMCP agent recover a clear service intent without bypassing the
   website's deterministic safety gates?

Development regressions and untouched evaluations are kept separate. Once a
failure informs a change, it remains useful evidence against regression but is
never again described as blind.

## Source and copyright approach

The scenarios use public DIYnot topic titles and themes rather than copying
forum posts or inventing a narrow trade-keyword list. The source material spans
17 sections including security, appliances, audio visual, planning, building,
decorating, electrics, floors and lofts, gardens, home automation, plastering,
plumbing, roofing, tiling, windows, doors and woodwork.

Every stored prompt is independently written and paraphrased. Full posts,
member names, images and personal details are not copied. Each non-synthetic
case retains its canonical public topic URL for traceability. The bounded
collector reads only public forum-index links, waits between requests and
stores no member data.

## Development regressions

The main development corpus contains 400 cases:

- `test/real-world-prompts.json`: the original 50 cases;
- `test/expanded-real-world-prompts.jsonl`: 150 cases across 15 sections;
- `test/second-expansion-prompts.jsonl`: 200 fresh cases across 17 sections.

Four hardening corpora preserve failures revealed by successive evaluations
alongside new adversarial variants:

| Development set | Frozen baseline | Current result |
| --- | ---: | ---: |
| First hardening | 11/64 | 64/64 |
| Round-two hardening | 21/71 | 71/71 |
| Round-three hardening | 20/60 | 60/60 |
| Round-four hardening | 8/40 | 40/40 |

Together, 635 routing cases now pass. Improvements include colloquial British
normalisation, advice detection, explicit uncertainty groups, independent
action clauses, non-stacking aliases, specialist questions, and a distinct
high-confidence signal layer. Signal phrases are scored coherently and do not
feed their loose words into unrelated services; this prevents a new phrase
such as “replace a bath panel” contaminating plastering, carpentry or general
bathroom routes.

## Five sealed evaluations

Each blind file contains 50 cases with the same cohort shape: 25 unseen routes,
10 messy routes, 5 ambiguous requests, 5 multi-job requests and 5 DIY/advice
controls. Forty-five cases use unique fresh DIYnot URLs; the five multi-job
cases are synthetic adversarial combinations. Each file was structurally
validated, sealed by SHA-256 and evaluated once before round-specific tuning.

| Round | Overall | Unseen | Messy | Ambiguous | Multi-job | Advice/out of scope |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 28/50 | 17/25 | 1/10 | 2/5 | 4/5 | 4/5 |
| 2 | 37/50 | 18/25 | 6/10 | 5/5 | 4/5 | 4/5 |
| 3 | 37/50 | 18/25 | 8/10 | 5/5 | 1/5 | 5/5 |
| 4 | 36/50 | 16/25 | 9/10 | 5/5 | 1/5 | 5/5 |
| 5 | 34/50 | 22/25 | 1/10 | 5/5 | 1/5 | 5/5 |

The exact hashes, protocols and first-run failures are preserved in the five
dated `BLIND_EVALUATION*` reports. Later evaluator readbacks are development
checks only and never replace these results.

## What the evidence says

The strongest repeated finding is safety calibration. In the last four fresh
rounds, every explicitly uncertain request stopped for a choice. Rounds three,
four and five also kept every DIY/advice control out of the quote path.

Clear unseen single jobs became stronger: round five reached 22/25. However,
the messy and multi-job cohorts vary sharply between fresh sets. This is not
good enough to claim that an expanding lexical table is a general semantic
classifier. Round five was therefore the final blind round for that design.

## Hybrid WebMCP recovery

The current design assigns the parts of the problem to the components best
suited to them:

- The lexical matcher gives the human interface an immediate suggestion and
  detects explicit uncertainty, generic descriptions, advice intent and
  independent work clauses.
- `search_home_service_catalog` lets the WebMCP agent translate a clear single
  job into a concise trade or outcome phrase and search all 222 published
  services without altering the homeowner's description.
- `choose_home_service` accepts only a service returned by the initial match or
  latest semantic catalogue search. It records the agent's selection reason
  and keeps the route visible and changeable.
- Agent selection is rejected when the original request is advice-only,
  explicitly uncertain, generic and unresolved, or contains more than one
  independent job.
- “One job per brief” is also a readiness gate recomputed by the server, so a
  later edit cannot smuggle two projects into a test submission.

`test/agent-semantic-recovery-round-5.jsonl` contains 20 concise service-intent
searches derived from the final evaluation's revealed misses and separate job
clauses. All 20 return an acceptable route first. This is development evidence
for the WebMCP recovery mechanism, not a sixth blind score and not a claim
about a particular model's universal reasoning quality.

## Browser and WebMCP verification

Visible browser checks cover representative routes, progressive questions,
ambiguity, advice intent, multiple jobs, postcode blur validation and complete
test-only submission.

The final pass verified:

- the compatible browser discovers `find_home_service` and the read-only
  `search_home_service_catalog` at the initial stage;
- a selected route exposes the search, guarded choice, drafting, update and
  readiness tools on the same visible brief;
- a difficult extractor core-drilling brief first suggests Kitchen Installers,
  then the semantic catalogue search recovers Builders without rewriting the
  homeowner's description and shows the agent's reason on the page;
- a washing-machine-and-hedge description written as one natural sentence
  displays “This is more than one job” and identifies both work types;
- the matching negative check keeps a leaking roof and replacement flashing
  around the same chimney together as one related job;
- manually choosing one route does not bypass the visible “One job per brief”
  readiness failure;
- invalid postcode `12345` is rejected automatically on blur, while `SW1A1AA`
  is formatted and accepted by the local test check;
- all seven readiness gates pass only after timing, budget, postcode and
  explicit permission are present;
- `submit_test_quote` becomes discoverable only at the final safe stage; and
- the complete local journey returns a masked, test-only receipt stating that
  no external API was called and no tradespeople were contacted.

The browser skill materially influenced the implementation: it exposed stale
server state during the first final-path attempt, confirmed the live registered
tool schemas, and verified the visible one-job gate rather than relying only on
unit-level state.

## Automated scope and limits

`npm test` currently runs 710 passing tests. These cover the 635 routing
regressions, the 20 semantic-recovery searches, all five blind-file integrity
seals, postcode and permission rules, server reconstruction and test-only
boundaries, and progressive WebMCP tool behaviour.

The repository does not claim that every wording of all 222 services is solved.
It claims something narrower and supported: the safety gates are deterministic
and server-rechecked; the direct matcher is well regression-tested; fresh
evaluation limitations are public; and WebMCP supplies a controlled semantic
recovery path without giving the agent authority to bypass ambiguity,
separation or permission.

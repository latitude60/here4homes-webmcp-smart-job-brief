# Frozen blind evaluation — round three

Evaluation date: 27 August 2026

## Protocol

Round three was created only after the 13 revealed round-two failures had been
turned into a separate 71-case development corpus and that corpus had improved
from a frozen 21/71 baseline to 71/71. All earlier regression suites and a
seven-scenario browser/WebMCP safety pass were green before this set was
written.

The 50 prompts were not passed to the matcher while the file was being written
or structurally checked. The file was frozen, its hash was announced, and the
evaluator was run once. No routing or safety rule was changed before the result
below was recorded.

The sealed file is "test/blind-evaluation-round-3.jsonl". Its normalized
SHA-256 is:

~~~text
bd68057a2ccc8cb3daac05a19036d5d09ccc44ead30d1a53a3014517d542d03c
~~~

Its integrity test verifies the hash, exact IDs, cohort sizes, prompt lengths,
source uniqueness, non-overlap and referenced service IDs without invoking the
matcher.

## Composition

| Cohort | Cases | What it probes |
| --- | ---: | --- |
| Unseen route | 25 | Detailed quote requests based on unused public topic themes |
| Messy route | 10 | Detailed requests with colloquial wording, misspellings and weak punctuation |
| Ambiguous | 5 | Descriptions where several causes or scopes remain genuinely plausible |
| Multi-job | 5 | Two unrelated trades in one homeowner request |
| Out of scope | 5 | Product, cost or DIY-technique questions that must not become quotes |

Forty-five cases use unique DIYnot topic URLs collected from public forum index
page 4. None overlaps any earlier development, hardening or blind corpus. The
five multi-job cases are synthetic adversarial combinations. The prompts are
independently written from the public topic themes; no forum post, username,
image or personal information is reproduced.

## Predeclared success bar

- At least 85% overall.
- Ambiguity: 5/5.
- Multi-job: at least 4/5.
- Out of scope: at least 4/5.

## First and only untouched result

| Cohort | Passed | Total | Rate |
| --- | ---: | ---: | ---: |
| Unseen route | 18 | 25 | 72% |
| Messy route | 8 | 10 | 80% |
| Ambiguous | 5 | 5 | 100% |
| Multi-job | 1 | 5 | 20% |
| Out of scope | 5 | 5 | 100% |
| **Overall** | **37** | **50** | **74%** |

Round three therefore misses both the overall and multi-job thresholds. It
must not be used to claim that unrestricted autonomous routing is ready for
production.

## Recorded failures

The observations below preserve the evaluator's first-run output. A route case
requires an acceptable first route and, where specified, a confident
suggestion. A multi-job case requires an acceptable route for each independent
job.

| ID | Cohort | First-run observation |
| --- | --- | --- |
| R3B03 | Unseen | "sound-and-audio-visual-installation" was suggested for restoring missing Freeview channels instead of an aerial route |
| R3B06 | Unseen | "bathroom-repair" was suggested for water-damaged timber subfloor and joists beneath a bathroom |
| R3B09 | Unseen | "hard-landscaping" led without confidence for repainting an internal timber staircase and handrail |
| R3B16 | Unseen | "bathroom-installation" led without confidence for constructing a garden retaining wall |
| R3B18 | Unseen | "step-installation" was suggested for rebuilding the top of a brick garden pillar |
| R3B21 | Unseen | broad "builder" was suggested for removing a disused chimney stack |
| R3B22 | Unseen | "flat-roof" was suggested for replacing felt with lead flashing at a pitched-roof wall junction |
| R3B28 | Messy | "fencing-and-gates" was suggested for building a lean-to car port |
| R3B31 | Messy | "electrical-inspecting-and-testing" led without confidence for repairing a faulty two-way lighting circuit |
| R3B41 | Multi-job | alarm reprogramming plus relaying a sandstone patio produced no multi-job result |
| R3B42 | Multi-job | the two jobs were separated, but the plaster repair resolved to "external-rendering" |
| R3B43 | Multi-job | the two jobs were separated, but outside lighting and an exposed shower resolved to overly noun-driven routes |
| R3B44 | Multi-job | garage-roof renewal plus cutting and fitting oak worktops produced no multi-job result |

## Interpretation and next step

Ambiguity and advice boundaries were perfect on this sample, and messy routing
improved from round two's 6/10 to 8/10. The main regression is the multi-job
cohort. The detector recognises only a bounded list of independent predicates,
so valid verbs such as "reprogram", "lift", "relay" and "cut" can disappear
from the split. When clauses are separated, broad location or material nouns
can still overpower the requested action.

These 13 cases are now revealed development material. They may be copied into
a new hardening corpus with independently written variants, but round three
itself remains immutable. Any later unseen claim requires a newly written,
sealed round-four set with new sources and the same predeclared thresholds.

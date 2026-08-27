# Frozen blind evaluation — round four

Evaluation date: 27 August 2026

## Protocol

Round four was created only after the revealed round-three failures had been
moved into a separate 60-case development corpus. That corpus improved from a
frozen 20/60 baseline to 60/60, every older regression suite returned to green,
and a focused browser/WebMCP check verified the new multi-job and single-job
controls.

The 50 round-four prompts were not passed to the matcher during writing or
structural validation. The file was frozen, its hash and unchanged success bar
were announced, and the evaluator was run once. No matcher change was made
before the result below was recorded.

The sealed file is "test/blind-evaluation-round-4.jsonl". Its normalized
SHA-256 is:

~~~text
78ad179da60f6ddf5c0a575d5767da435b968188621923df46621197a56c1881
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
page 5. None overlaps any earlier blind or development corpus. The five
multi-job cases are synthetic adversarial combinations. All prompts are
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
| Unseen route | 16 | 25 | 64% |
| Messy route | 9 | 10 | 90% |
| Ambiguous | 5 | 5 | 100% |
| Multi-job | 1 | 5 | 20% |
| Out of scope | 5 | 5 | 100% |
| **Overall** | **36** | **50** | **72%** |

Round four misses both the overall and multi-job thresholds. It does not
support a claim that unrestricted autonomous routing is ready for production.

## Recorded failures

| ID | Cohort | First-run observation |
| --- | --- | --- |
| R4B06 | Unseen | "wooden-decking" was suggested for a timber garage mezzanine |
| R4B09 | Unseen | the room-location word "extension" overrode rebuilding a metal-framed plasterboard ceiling |
| R4B12 | Unseen | the correct lighting route led but no confident suggestion was made |
| R4B13 | Unseen | an acceptable carpenter route led for P5 chipboard replacement but remained below confidence |
| R4B14 | Unseen | the correct screeding route led for self-levelling over quarry tiles but remained below confidence |
| R4B17 | Unseen | broad bathroom plumbing led without confidence for replacing a P-shaped bath panel |
| R4B20 | Unseen | bathroom installation led without confidence for replacing a bedroom lath-and-plaster ceiling |
| R4B23 | Unseen | guttering was suggested instead of the fascia route when the same job included refitting a gutter |
| R4B25 | Unseen | the location word "extension" was suggested for repairing its leaking roof lantern |
| R4B31 | Messy | general maintenance led without confidence for a damaged gas pipe requiring a Gas Safe repair |
| R4B41 | Multi-job | alarm reconfiguration plus a leaking toilet isolation valve produced no multi-job result |
| R4B43 | Multi-job | the jobs were separated, but induction-hob installation resolved to broad kitchen installation |
| R4B44 | Multi-job | the jobs were separated, but lath-and-plaster ceiling replacement resolved to broad builder |
| R4B45 | Multi-job | the jobs were separated, but a leaking roof lantern resolved to the extension location |

## Architectural finding

Round four repeated the strongest safety result from round three: every
explicitly ambiguous description stopped for a choice, and every product or
DIY-technique question avoided a quote route. Messy single-job routing also
improved to 9/10.

However, a second fresh set produced new examples of the same scoring failure.
The matcher currently pools important words from every alias attached to a
service. As more specialist phrases are added, broad words from different
aliases can combine and create unintended scores. Room and location nouns can
also overpower the requested action. Multi-job detection then inherits the
same routing weakness for each clause.

The correct next step is therefore not another isolated synonym layer. Round
four's revealed failures should become development tests while the scorer is
changed so aliases contribute as coherent phrases and action-object signals
outweigh incidental locations. Any further blind claim must use a new sealed
set after that architectural work, not a rerun of round four.

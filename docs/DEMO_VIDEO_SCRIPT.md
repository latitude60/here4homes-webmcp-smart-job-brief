# Under-three-minute demo video

## Recording target

- **Title:** Here4Homes.uk Smart Job Brief — WebMCP Challenge demo
- **Target length:** 2 minutes 45 seconds
- **Hard maximum:** 2 minutes 59 seconds
- **Format:** 16:9, 1080p, clear spoken audio, no copyrighted music
- **Privacy:** use only the synthetic examples below; hide personal tabs,
  notifications, bookmarks and account details
- **Publishing:** public YouTube video, not unlisted or private

Record this as short clips and remove typing, loading and dead air. Begin with
the live app already open and the Site tools panel available. The product must
be visibly working within the first 15 seconds.

## Prepared demonstration inputs

### Main artificial-grass brief

> Replace our patchy 5m x 7m back lawn with dog-friendly artificial grass. The
> ground gets muddy and drains poorly, so include a proper sub-base and drainage.
> Access is through a 90cm side gate and the existing turf must be removed. We
> would like the work within a month and expect a budget of about £3,500.

Use:

- timing: `within-1-month`
- budget: `2500-5000`
- invalid postcode: `SW1A`
- valid synthetic postcode: `SW1A 1AA`

### Semantic recovery brief

> Core-drill a neat 162-millimetre opening through our external kitchen wall for
> a new extractor duct, fit the sleeve and outside grille and weather-seal the
> penetration.

Semantic service query:

> builder core drilling external wall extractor opening

### Multiple-job guard brief

> Repair the washing machine because it will not spin with clothes inside; also
> reduce and reshape the overgrown boundary hedge and remove the cuttings.

## Timed script and screen actions

### 0:00–0:18 — Show the useful result immediately

**On screen:** The public app is open with its permanent TEST MODE banner. Use
`find_home_service` with the main artificial-grass brief, then show the returned
Artificial Grass route.

**Narration:**

“A homeowner knows the result they want, but not always the trade name or the
right page. They describe the job once. The agent uses Here4Homes' WebMCP tool
and takes them straight to Artificial Grass from 222 real service routes.”

### 0:18–0:42 — Build one shared brief

**On screen:** Use `choose_home_service` with a short visible reason. Show the
page URL, the reason, the progressive form and Provided/Missing labels.

**Narration:**

“The agent is not filling a hidden form. It chooses only a route the site has
offered, records why, and updates the same page the homeowner sees. Measurements,
drainage, access, removal, timing and budget are already in their description,
so the site does not ask for them again.”

### 0:42–1:05 — Demonstrate semantic recovery

**On screen:** Jump to a fresh clip with the core-drilling brief. Show the
initial candidates, call `search_home_service_catalog` with the concise semantic
query, and select Builders with a visible reason.

**Narration:**

“Literal matching can be distracted by words such as ‘kitchen’. WebMCP gives
the agent a read-only semantic second pass over the site's own catalogue. The
original request stays unchanged, and the site permits only a returned service.
Here the agent correctly recovers Builders.”

### 1:05–1:25 — Show a gate the agent cannot bypass

**On screen:** Jump to the multiple-job brief. Show “This is more than one job”,
the failed one-job gate and the absence of permission and final-submit tools.

**Narration:**

“Autonomy has limits. This request contains an appliance repair and separate
hedge work. The page requires two briefs. Choosing a plausible trade cannot
bypass that rule, and no permission or submission tool is exposed.”

### 1:25–2:18 — Complete the safe main journey

**On screen:** Return to the artificial-grass clip. Show the recognised details,
timing and budget. Enter `SW1A`, leave the field and show the immediate error.
Correct it to `SW1A 1AA`, run `check_home_postcode`, then show the readiness
panel with only permission remaining.

**Narration:**

“Back on the main brief, the website owns the gates. An incomplete postcode is
rejected as soon as the field loses focus. The full synthetic postcode receives
a short-lived proof tied to this page session. The server also checks that this
is one clear job, the route is allowed, the description is detailed, and timing
and budget use visible choices.”

### 2:18–2:37 — Permission and receipt

**On screen:** State explicit test permission, call
`record_quote_permission({ confirmed: true })`, show `submit_test_quote` appear,
call it, and display the receipt.

**Narration:**

“Permission is separate and can never be inferred. Only after I explicitly
grant it does the final tool appear. The server rechecks the visible brief and
returns a test receipt: no live lead, no tracking row and no tradesperson
contact.”

### 2:37–2:50 — Finish on the principle

**On screen:** Show the staged Site tools list beside the final receipt, then the
project name and live URL.

**Narration:**

“The agent handles meaning. The website handles rules. The homeowner sees both
and keeps the final say. That is Here4Homes.uk Smart Job Brief.”

## Recording checklist

- Open the live URL, not localhost.
- Use ChatGPT's in-app browser with Site tools enabled.
- Keep the permanent TEST MODE banner visible in the opening and receipt shots.
- Make tool names readable at least once.
- Use jump cuts; do not make judges watch typing or loading.
- Keep the finished export below 2:55 to leave a safe margin.
- Listen to the full exported audio before uploading.
- Upload to YouTube as **Public** and test the URL while signed out.
- Put the live app and public repository links in the YouTube description.

## YouTube description

Here4Homes.uk Smart Job Brief turns a homeowner's ordinary words into a clear,
correctly routed home-job brief through WebMCP. The AI agent handles meaning;
the website owns service choices, safety gates and explicit permission; the
homeowner sees the same state throughout.

Live test-only app:
https://here4homes-smart-job-brief.manyhands.chatgpt.site/

Public source and tests:
https://github.com/latitude60/here4homes-webmcp-smart-job-brief

Built by Latitude60 Ltd for the 2026 WebMCP Challenge.

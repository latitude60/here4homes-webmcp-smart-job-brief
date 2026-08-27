# Pre-existing baseline and challenge work

## Before the WebMCP Challenge

Here4Homes.uk already had:

- a WordPress consumer website with 222 published trade/service pages;
- conventional links and forms for requesting quotes;
- a limited native MyJobQuote API experiment;
- private server-side validation, consent handling, provider metadata caching,
  duplicate controls and tracking logic.

Those production components are not copied into this public challenge app and
are not presented as challenge work.

## Built for the WebMCP Challenge

This directory adds:

- WebMCP tools registered with `document.modelContext.registerTool(...)`;
- natural-language matching to the correct Here4Homes service page;
- ambiguity handling and multi-job detection;
- job-specific follow-up questions;
- a visible shared brief with Provided, Inferred and Missing provenance;
- explicit, inspectable readiness gates;
- permission that cannot be inferred from other fields;
- progressive exposure of the final test-submit tool;
- a public, credential-free local demo and an optional provider test adapter;
- a server that has no live provider mode and no tracking writer.

The generated public service catalogue contains only public page metadata from
Here4Homes and can be regenerated with `npm run build:catalog`.

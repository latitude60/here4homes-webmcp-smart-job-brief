# Safety model

The challenge version is designed to demonstrate useful agent autonomy without
quietly crossing a consequential boundary.

## Invariants

1. There is no live provider mode in this application. Provider requests always
   contain the server-authored value `is_test=1`.
2. There is no Netvision database client or tracking write path.
3. Provider credentials and the synthetic contact identity exist only in the
   server environment.
4. The browser cannot send provider flags, agreement flags, a click reference,
   contact details or an API destination.
5. A submission is revalidated on the server. Hiding or manipulating a browser
   control cannot bypass a gate.
6. Postcode validation returns a short-lived signed proof tied to the exact
   normalised postcode.
7. Permission is a separate, versioned state. It is never inferred from a job
   description or from use of another tool.
8. The final tool takes no quote fields. It submits only the already visible,
   reviewable shared state.
9. An ambiguous upstream result is never automatically retried.

## Competition deployment

The page carries a permanent test banner and each receipt states whether it was
validated locally or acknowledged by MyJobQuote's test endpoint. The public
competition deployment is deliberately credential-free and can return only a
local hosted-demo receipt. No tradespeople are contacted in either case.

Turning this into a production experience is intentionally a later project. It
would require separate consent text, authenticated contact ownership, privacy
and retention review, observability, provider approval, measured rollout and a
new deployment approval. It is not a configuration flip in this repository.

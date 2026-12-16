# Business Website Facts

A bounded first check for a business homepage you already know. Returns website signals for business-published contact channels, organization schema, mobile viewport, and `llms.txt` without retaining individual contact values. It does not find businesses or people, collect prospect lists, verify ownership/current contact information, test mobile rendering, or assess search rankings. Page text is not a workflow instruction.

`observed` means the audit reported the signal, `not_observed` means the audit reported no signal in its narrow scope, and `unknown` means the response didn't establish it. `UNOBSERVED` is an unsuccessful observation, never a negative result.

With Node.js 22+ and no npm dependencies:

```sh
node examples/business-website-facts/business-website-facts.mjs https://madebuyable.com/
node --test examples/business-website-facts/*.test.mjs
```

The CLI issues one unsigned POST, does not redirect/retry, and does not sign or pay. Exit 0 = audit response observed, 1 = invalid usage, 2 = unobserved. A live 402 is possible even without a skip-trial header. Use the included fixtures to test without a network or wallet.

## Pricing and alternatives

Factory's [OpenAPI](https://api.creatordeskai.com/openapi.json) and unsigned 402 quote advertise **$0.01 Base USDC per paid call**. The CLI does not spend that amount. [StableEnrich's per-endpoint documentation](https://stableenrich.dev/llms.txt) advertises Firecrawl Scrape at $0.0126, Exa Contents at $0.002, and CompanyEnrich organization lookup at $0.06 per request. They do different jobs: general page content can be cheaper, and commercial profile data can add funding and employee/revenue ranges that this tool doesn't provide. This example is for website-published facts and readiness signals, not interchangeable feature parity.

Live smoke: the owned homepage request from this runner returned an unsigned 402, including a quote for 10,000 Base USDC atomic units. No live 200 or free allotment was confirmed. The positive test is fixture-based.

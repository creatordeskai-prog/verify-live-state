# Business Website Facts

See the website signals returned by the existing Factory audit: business contact availability, organization schema, mobile viewport and `llms.txt`. This example never outputs raw contact values. It does not find businesses or people, verify contact information, test mobile rendering, or predict rankings.

## Try the free static sample

With Node.js 22+ and no npm dependencies:

```sh
node examples/business-website-facts/business-website-facts.mjs --sample
node --test examples/business-website-facts/*.test.mjs
```

The [public sample](https://api.creatordeskai.com/v1/extract-business-audit/sample) is a GET and is always a fictional homepage example, not a live observation. The CLI marks it `SAMPLE` with `liveTargetFetched: false`.

## Live API

[OpenAPI](https://api.creatordeskai.com/openapi.json) documents `POST /v1/extract-business-audit`, a **paid-only** route at **$0.01 in Base USDC** per call. A paid integration must explicitly authorize payment using its own x402 client. This CLI is unsigned and cannot pay: supplying a homepage URL instead of `--sample` only probes the route, and HTTP 402 is expected. It stops after that single request without a redirect or retry. A live unsigned check confirmed the quote, not paid fulfillment.

Signals are `observed` when reported, `not_observed` when absent in the response's narrow inspection scope, and `unknown` when not established. `UNOBSERVED` denotes a blocked or unusable observation, never a negative result. Exit 0 = sample or observation; 1 = invalid usage; 2 = unobserved.

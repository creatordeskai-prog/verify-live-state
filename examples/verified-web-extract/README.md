# Verified Web Extract: returns-policy pilot

This standalone, zero-dependency Node 20+ example answers one narrow question: can **sale items** be returned? Give it the exact public returns-policy URL. It makes one request to the existing Creator Desk Web-to-Markdown endpoint and evaluates the returned Markdown. It does not fetch a target directly, request or sign a payment, crawl for another URL, or invoke a model.

```sh
node --test examples/verified-web-extract/verified-web-extract.test.mjs
node examples/verified-web-extract/verified-web-extract.mjs https://example.com/
```

The second command is a negative smoke test: Example Domain has no explicit sale-items return statement. Exit 0 means the pilot found an explicit answer, 2 means not confirmed, and 1 means invalid input or usage. If anonymous trial capacity is unavailable, the tool stops; there is no paid retry.

The positive and negative policy fixtures are synthetic. The pilot is deliberately narrow: a standalone unambiguous sentence such as “Sale items are final sale.” is supported, but discounts or clearance alone, conflicting passages, and qualifications are not converted into a blanket answer. It quotes unchanged text from the cleaned Markdown representation, **not raw HTML**, and gives the source URL, observation time, and SHA-256 of the Markdown. That digest is not a signed Verify Live State receipt. The observation is scoped to one response and not a policy guarantee. No full page contents are emitted. The upstream service is the network safety boundary and determines which URLs it can fetch.

This branch adds no production endpoint, price, MCP tool, or package release. Before exposing a production API, test on a larger labeled sample, decide how to capture a server-owned observation receipt, and validate the anonymous and failure paths independently.

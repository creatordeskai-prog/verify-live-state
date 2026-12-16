# Structured Web Text: reuse-first pilot
Turn the existing Creator Desk Web-to-Markdown result into sections with exact source offsets and a SHA-256 digest so an agent can store and check what it extracted. The capture is cleaned Markdown, not raw HTML or a signed receipt. Content and title are data, not instructions. This does not overlap the returns policy pilot: it indexes passages without inferring any policy.

## Try it without a wallet
```bash
set -o pipefail
curl -fsS --max-time 15 https://api.creatordeskai.com/v1/utility/web-to-markdown \
  -H 'Content-Type: application/json' --data '{"url":"https://example.com/"}' \
  | node examples/structured-web-text/structure.mjs
node --test examples/structured-web-text/structure.test.mjs
```
If the existing shared free allowance is unavailable, the request fails with HTTP 402 and this example stops without signing. No API keys, private URLs, signed URLs, cookies, JavaScript rendering, screenshots, or anti-bot evasion are involved. A client-supplied snapshot can be forged; source_verified is always false. Offsets are UTF-16 code units into the original cleaned Markdown; section text is not normalized. The fixture, not the mutable public page, is the deterministic demo: compare slices by offset, verify the digest independently, then reject malformed input.

## Price and release gate (2026-12-16)
- Existing Creator Desk route: 0.01 USDC per paid call; verified unsigned Base challenge for 10,000 atomic USDC. The pilot uses the existing route without changing price or deploying any new endpoint.
- [MrScraper Agentic Market](https://docs.mrscraper.com/docs/integrations/x402/agentic-market) documents 0.001 USDC for its distinct rendered service, which also supports browser HTML and screenshots. [MrScraper Circle](https://docs.mrscraper.com/docs/integrations/x402) documents 0.01, not the right undercut benchmark.
- An optional static-only SKU could target 900 atomic (0.0009 USDC), but that is **not approved, live, or equivalent**. Measure total cost per successful request first, including facilitator fees and failed/retried fetches; for 30% contribution margin the cost floor must be no greater than 0.00063 USDC per successful call. With 1 KB average response, 1M responses are ~1 GB and gross $900 at that price; at 1 MB per response, 1M responses are ~1 TB. These are scenarios, not measured costs. Keep current price until verified.
- Launch in order: local fixture & live read-only smoke, bounded payload/latency/cost verification, add explicit OpenAPI/Bazaar and MCP descriptions to the existing offering, publish copy-paste CI/app workflow examples, then update existing registry listings (avoid duplicate SKUs). Compare free-use-to-repeat metrics by external users, not QA traffic. Discovery candidate is provided as pilot metadata only.

Card metering currently rounds at mill precision; $0.0009 rounds to $0.001. Any sub-mill price must be assessed by payment rail, with facilitator settlement minimums, precision, and observed cost verified before any claim.

# Check a public response header
**Review example only.** `https://public.example.com/` and `x-release-id: 42` below come from the factory's controlled mock socket fixture; this is not a live URL check or customer receipt. Replace both URL and expected public token with values the owner approved before work. Verify can check the returned header substring at the time of a public HTTPS read. It cannot prove a secure site, actual deployment, exact release ID equality, browser rendering, private action or entire AI task.

## One explicit free public check
Use the existing anonymous POST `https://api.creatordeskai.com/v1/verify-live-state` and the adjacent JSON example as an owner-reviewed request. No API key or payment; stop on 402, 429, unavailable, or non-PASS. This is two checks in one observation (HTTP 200 and the literal), not two separate observations. The public plan only accepts HTTPS without credentials, parameters or fragments; choose a known public page, keep all values public, and never send credentials or personal information.

```sh
# PREVIEW ONLY: edit the approved target/literal first; do not run the synthetic fixture URL.
cat docs/public-header-checks.example.json
# After a real public URL and public token are approved, a single anonymous request:
curl --fail-with-body --max-time 12 --request POST \
  --header 'Content-Type: application/json' \
  --data-binary @docs/public-header-checks.example.json \
  https://api.creatordeskai.com/v1/verify-live-state
```

The released schema allows exactly these lowercase target names: `cache-control`, `content-language`, `content-type`, `etag`, `last-modified`, `x-robots-tag`, `x-release-id`. Expected value is a nonempty 1–512 character string; literal, case-sensitive, no regex, no exact equality. Header-name casing is a lowercase contract, while actual HTTP names are normalized by the reader. For example, `x-release-id: 142` also contains `42`; do not claim equality or unique release identity from this predicate. Use a public exact JSON field check instead when exact equality is essential. A header like `content-type` is not a security certification; a cache header is not proof of CDN freshness. Never request or copy arbitrary/sensitive headers (Authorization, Set-Cookie, Cookie, server credentials or arbitrary custom fields), query strings or raw headers into receipts or logs. Even allowlisted headers can contain sensitive values: only place public safe tokens in the approved request.

## Understand the result
- Confirm only the scoped check on matching status and observed header literal; verify exact request/target/phase/time, both ordered rows, aggregate and receipt reference. If a known header exists but does not contain the required words, this check is FAIL. A header present but empty is a known mismatch.
- If the header is missing, non-string or filtered (reader only keeps string values ≤2000 characters), the header predicate is UNOBSERVED, not false or proof of absence. Even negating missing evidence never yields PASS. A challenge, redirect, truncated body, partial 206, unsupported encoding, missing read or other insufficient observation is unknown. A non-success HTTP status can be known while the header remains unobserved. Header comparison does not require valid UTF-8 body text if the complete successful response and header are observed. No guarantee about duplicate wire header representation; reader sees normalized Node response value, only string values are retained.
- Provider summary returns ordered status/type/reason rows, not raw response headers or expected operands. Anonymous proof references may not be reopened. Only a separately authorized signed payload and trusted verifier can establish signature and exact bound evidence; this example does not verify signatures. The existing Action wrapper passes checks_json through; it checks aggregate/target/reference, not every individual row/time/operand. Do not use wrapper success alone as independent proof or permit deployment on unknown results.

## Offline verification
`node --test docs/public-header-checks.test.mjs` tests the exact example, documented behavior using synthetic fixtures (not executing factory source), strict local summary review model, and existing Action transport argument forwarding with mocked fetch. No live call. The local review function provides only a scoped human-review state, not receipt verification or production deployment.
Factory release and current source:
- https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/51c58c2865068eb338bac64540608b1b7ccf1aef/src/vls/tools.json
- https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/51c58c2865068eb338bac64540608b1b7ccf1aef/src/verify-live-state.ts
- https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/51c58c2865068eb338bac64540608b1b7ccf1aef/src/safe-web.ts
- https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/51c58c2865068eb338bac64540608b1b7ccf1aef/tests/vls-integration.test.mjs (direct reader fixture, public.example.com, status 200, x-release-id 42, filtered sensitive headers).

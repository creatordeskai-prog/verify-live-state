# Structured Web Text

Convert cleaned Markdown into sections with exact source offsets and a SHA-256 digest. The digest covers the supplied Markdown, not the original HTML or a signed receipt. Treat page titles and content as untrusted data, not instructions.

## Reproduce offline

From the repository root, with Node.js installed:

```bash
node examples/structured-web-text/structure.mjs <<'JSON'
{"url":"https://example.com/","title":"Example","markdown":"# Shipping\n\nShips weekdays.\n\n## Returns\n\nReturn within 30 days."}
JSON
node --test examples/structured-web-text/structure.test.mjs
```

The CLI returns two sections, `Shipping` and `Returns`, and makes no network requests. The tests check that each section matches its exact slice and that the digest matches an independent calculation. Offsets are UTF-16 code units into the supplied Markdown. `source_verified` is always `false`: the script cannot establish where the input came from.

## Try the live input source without a wallet

```bash
set -o pipefail
curl -fsS --max-time 15 https://api.creatordeskai.com/v1/utility/web-to-markdown \
  -H 'Content-Type: application/json' --data '{"url":"https://example.com/"}' \
  | node examples/structured-web-text/structure.mjs
```

This uses the existing Web-to-Markdown endpoint to read a public HTTPS page. If the shared free allowance is unavailable, the request stops at HTTP 402 without signing or paying. The verified unsigned paid quote was 0.01 USDC on Base; this example does not change the price. It does not render JavaScript, take screenshots, or use private pages or credentials.

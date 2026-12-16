# Grounded Docs Search

Query a small catalog you own or are authorized to include. Returns source URLs and the exact supplied excerpt, if any. It does not fetch URLs, accept credentials, crawl the web, verify source text, or imply the excerpt is current. In customer data, do not include secrets. Demo titles and keywords point to real Creator Desk links; no synthesized quotations.

```sh
node examples/grounded-docs-search/search.mjs "github actions deployment" 1
cat your-catalog.json | node examples/grounded-docs-search/search.mjs "your product query" 3 --catalog-stdin
node --test examples/grounded-docs-search/search.test.mjs
```

Catalog shape: an array of {title, url, tags?, excerpt?}. Max 100 records, 128 KiB input, 500 characters per excerpt and 5 results. Status `no_match` exits 2; invalid input exits 1. Source is caller-supplied unless using the included demo. No user-facing endpoint is live.

`tool.json` illustrates an optional MCP adapter’s input shape. This example is a local CLI only, not a registered or deployed MCP tool.

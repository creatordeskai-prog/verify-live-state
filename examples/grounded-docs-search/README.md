# Grounded Docs Search (pilot)

Query a small catalog you own or are authorized to include. Returns source URLs and the exact supplied excerpt, if any. It does not fetch URLs, accept credentials, crawl the web, verify source text, or imply the excerpt is current. In customer data, do not include secrets. Demo titles and keywords point to real Creator Desk links; no synthesized quotations.

```sh
node examples/grounded-docs-search/search.mjs "github actions deployment" 1
cat your-catalog.json | node examples/grounded-docs-search/search.mjs "your product query" 3 --catalog-stdin
node --test examples/grounded-docs-search/search.test.mjs
```

Catalog shape: an array of {title, url, tags?, excerpt?}. Max 100 records, 128 KiB input, 500 characters per excerpt and 5 results. Status `no_match` exits 2; invalid input exits 1. Source is caller-supplied unless using the included demo. No user-facing endpoint is live.

**Price hypothesis:** free locally; proposed $0.001/hosted lookup only if a recurring private/curated catalog use case and operating cost are measured. That's below Exa’s [$0.004 Lite / $0.007 Auto per search](https://exa.ai/pricing/) but narrower and not whole-web search. No paid provider call required; $1 gross per 1,000 lookups before infrastructure or settlement costs. Hosting authorized catalogs and tenant isolation would be a separate release gate. See tool.json for a proposed scope; not registered or deployed.

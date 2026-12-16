# Verify Live State

Verify a public HTTPS URL against explicit checks before reporting completion. The tools expose what was observed, not whether a separate action is authorized.

- Remote Streamable HTTP MCP: https://creatordeskai.com/mcp
- Local stdio from this checkout: `npm install --ignore-scripts && node index.mjs`.
- Tools: `verify_live_state` and `verify_receipt`

For a first check, call `verify_live_state` with `{"target_url":"https://example.com","preset":"http_healthy"}`. A routed challenge is not a charge. For private receipts, create a developer key using [GitHub device flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow) (client ID `Ov23liRzmGYwfxeeDjrN`, no scopes), then exchange its GitHub access token at `POST https://api.creatordeskai.com/v1/keys/free` with a Bearer header. Provide the key as the process environment variable `VLS_API_KEY`. Don't put credentials in targets or check values. The bridge doesn't sign, forward payment signatures, or pay wallets. Do not assume the tool verifies claims outside the submitted checks.

## Reproduce the live check without paying

Call `verify_live_state` at the [remote MCP endpoint](https://creatordeskai.com/mcp), or run the two free-tier requests below. They send no wallet signature, never follow redirects, and stop if the free tier returns a non-200 status (including an x402 quote).

```sh
curl --fail-with-body -sS https://api.creatordeskai.com/v1/verify-live-state \
  -H 'Content-Type: application/json' \
  --data '{"target_url":"https://example.com/","preset":"http_healthy","checks":[{"type":"output_contains","expected":"Example Domain"}]}'

curl --fail-with-body -sS https://api.creatordeskai.com/v1/verify-live-state \
  -H 'Content-Type: application/json' \
  --data '{"target_url":"https://example.com/","preset":"http_healthy","checks":[{"type":"output_contains","expected":"VLS_EXAMPLE_RELEASE_MARKER_7B4F9"}]}'
```

The first check should return `PASS`; the second should return `FAIL` even though the target returns HTTP 200. If the target or network changes, treat the observed response as authoritative. See the [machine-readable proof](evidence/verify-live-state.json) for what was observed and what is not proven. Customer receipts are private by default.

## GitHub Actions CI/CD Gate

Place this step **after your deployment step**. Replace the URL with your public release or health endpoint. The action runs on Node 24 and uses its built-in fetch. No npm install is needed for the action. Pin the action to a reviewed commit SHA in production.

```yaml
- uses: creatordeskai-prog/verify-live-state@main
  id: verify
  with:
    target_url: https://your-app.example/health
    preset: http_healthy
```

For a private receipt, pass `api_key: ${{ secrets.VLS_API_KEY }}`. A GitHub-verified key provides 100 free calls per UTC day, while an anonymous call uses the 15-per-IP daily allowance. A quota response or network failure stops the step without payment. For an independently known release marker, set `checks_json: '[{"type":"json_path_equals","target":"/release","expected":"approved-release-id"}]'` instead of a preset. The expected ID must come from your build output, not the live page being checked. Outputs are `verdict`, `receipt_id`, `receipt_url`, and `canonical_sha256` (empty for non-JSON). Default `fail_on_halt: 'true'` fails both FAIL and HALT_AND_RECHECK. Set `fail_on_halt: 'false'` only when a later step explicitly handles HALT_AND_RECHECK.

## README badge

Add this after you wire Verify Live State into your repository. It shows adoption, not a current PASS.

```markdown
[![Verified with Verify Live State](https://img.shields.io/badge/Verified%20with-Verify%20Live%20State-167D68.svg)](https://creatordeskai.com/#proof-before-done)
```

For live GitHub Actions run status, install the [verification workflow example](examples/github-action-verify.yml), then [create a workflow status badge](https://docs.github.com/en/actions/how-tos/monitor-workflows/add-a-status-badge) in your repository.

## Local agent tool examples

- [Structured Web Text](examples/structured-web-text/README.md): turn supplied Markdown into addressable sections with exact offsets and a SHA-256 digest of the input. The local CLI does not verify or fetch the source page.
- [Grounded Docs Search](examples/grounded-docs-search/README.md): search a small catalog you supply and get matching source links and excerpts. It does not search the live web or check that excerpts are current.
- [Business Website Facts](examples/business-website-facts/README.md): try a free static sample of website audit signals. The sample does not inspect a live site; the existing live audit is paid separately.

These are runnable examples with local tests, not new hosted endpoints or registered MCP tools. For maintainers, the [agent tool launch checklist](docs/agent-tool-launch-checklist.md) covers validation and release evidence.

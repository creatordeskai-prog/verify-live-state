# Verify Live State

Give AI agents a way to check their work before saying “done.”

- **Before:** define what counts as done and the observable evidence that would prove it.
- **During:** check public HTTPS evidence at important checkpoints. If it does not match, investigate, correct the work within its authorized scope, and check again.
- **At the end:** verify the result against the original requirements before reporting completion.

Verify Live State checks explicit requirements against public HTTPS pages and JSON endpoints, returning a scoped verdict and signed receipt. A compatible AI or workflow must be configured to call the tools at those checkpoints. It cannot verify every kind of task, access private evidence, or authorize separate actions.

## Start here

- **Try without installing anything:** [live checker and developer guide](https://creatordeskai.com/verify-live-state/#test).
- **Remote MCP:** add `https://creatordeskai.com/mcp` as a Streamable HTTP server in a compatible client.
- **Local stdio MCP:** use Node.js 20 or newer and the published [npm package](https://www.npmjs.com/package/@creatordeskai/verify-live-state/v/1.0.0).

```sh
npx -y @creatordeskai/verify-live-state@1.0.0
```

This command starts an MCP stdio server, not a standalone verification command. For a client with a command-and-arguments configuration, use `npx` as the command and `["-y", "@creatordeskai/verify-live-state@1.0.0"]` as the arguments. Set optional `VLS_API_KEY` securely in the client environment for authenticated requests. See the [client-specific setup instructions](https://creatordeskai.com/verify-live-state/#install).

To run from this repository instead: `npm install --ignore-scripts && node index.mjs`.

The two verification tools are `verify_live_state` and `verify_receipt`. Anonymous access is free for 15 checks per IP per UTC day; a free GitHub-verified developer key gives 100 checks per UTC day. The bridge never pays an x402 quote.

For a first check, call `verify_live_state` with `{"target_url":"https://example.com","preset":"http_healthy"}`. A routed challenge is not a charge. For private receipts, create a developer key using [GitHub device flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow) (client ID `Ov23liRzmGYwfxeeDjrN`, no scopes), then exchange its GitHub access token at `POST https://api.creatordeskai.com/v1/keys/free` with a Bearer header. Provide the key as the process environment variable `VLS_API_KEY`. Don't put credentials in targets or check values. The bridge doesn't sign, forward payment signatures, or pay wallets. Do not assume the tool verifies claims outside the submitted checks.

Prefer help connecting your existing AI where supported? The [$49 one-time Assisted Setup](https://creatordeskai.com/fix-your-ai/#pricing) includes a 15-minute setup call to connect and test it. A compatible AI workspace is required for automatic tool calls.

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
- uses: creatordeskai-prog/verify-live-state@v1.0.0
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

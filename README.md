# Verify Live State

Give AI agents a way to check their work before saying “done.”

- **Before:** define what counts as done and the observable evidence that would prove it.
- **During:** check public HTTPS evidence at important checkpoints. If it does not match, investigate, correct the work within its authorized scope, and check again.
- **At the end:** verify the result against the original requirements before reporting completion.

Verify Live State checks explicit requirements against public HTTPS pages and JSON endpoints, returning a scoped verdict and signed receipt. A compatible AI or workflow must be configured to call the tools at those checkpoints. It cannot verify every kind of task, access private evidence, or authorize separate actions.

## Start here

[Open the no-install checker](https://creatordeskai.com/verify-live-state/#test), keep `https://example.com/` and select **Verify now**. Expect `PASS` if the page returns a healthy HTTP status. This tests availability only. A stale page can pass.

| What do you need? | Where to start |
| --- | --- |
| Check for specific text on a public page | [Compare two REST results](#reproduce-the-live-check-without-paying) using curl. The same HTTP 200 page can pass one check and fail the other. |
| Check a release after deployment | Use the [GitHub Marketplace Action v1.0.0](https://github.com/marketplace/actions/verify-live-state). [Configure the gate](#github-actions-cicd-gate) with a marker from your build. |
| Connect an agent with Streamable HTTP | Add the shared MCP server at `https://creatordeskai.com/mcp`. It also advertises other tools. |
| Connect a client that launches a local process | Use the [npm bridge v1.0.0](https://www.npmjs.com/package/@creatordeskai/verify-live-state/v/1.0.0) below with Node.js 20 or newer. It exposes only `verify_live_state` and `verify_receipt` and contacts the shared server. |

A dedicated verification-only remote endpoint is not available here. Your host must call the tool and decide whether to continue.

For agents choosing a verification route, use the [machine-readable first-check example](examples/agent-first-check.json). It shows one free public check and when to stop without paying. It is guidance, not a hosted endpoint or a release authorization.

## Connect with MCP

```sh
npx -y @creatordeskai/verify-live-state@1.0.0
```

This command starts an MCP stdio server, not a standalone verification command. For a client with a command-and-arguments configuration, use `npx` as the command and `["-y", "@creatordeskai/verify-live-state@1.0.0"]` as the arguments. Set optional `VLS_API_KEY` securely in the client environment for authenticated requests. See the [client-specific setup instructions](https://creatordeskai.com/verify-live-state/#install).

To run from this repository instead: `npm install --ignore-scripts && node index.mjs`.

The two verification tools are `verify_live_state` and `verify_receipt`. Anonymous access is free for 15 checks per IP per UTC day; a free GitHub-verified developer key gives 100 checks per UTC day. The bridge never pays an x402 quote.

For a first check, call `verify_live_state` with `{"target_url":"https://example.com","preset":"http_healthy"}`. A routed challenge is not a charge. For private receipts, create a developer key using [GitHub device flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow) (client ID `Ov23liRzmGYwfxeeDjrN`, no scopes), then exchange its GitHub access token at `POST https://api.creatordeskai.com/v1/keys/free` with a Bearer header. Provide the key as the process environment variable `VLS_API_KEY`. Don't put credentials in targets or check values. The bridge doesn't sign, forward payment signatures, or pay wallets. Do not assume the tool verifies claims outside the submitted checks.

Prefer help connecting your existing AI where supported? The [$49 one-time Assisted Setup](https://creatordeskai.com/fix-your-ai/#pricing) includes a 15-minute setup call to connect and test it. A compatible AI workspace is required for automatic tool calls.

## Reproduce the live check without paying

Compare expected text with the same public page using REST.

Run these requests **one at a time** with curl 7.76 or newer. Each uses one free check when accepted. Stop if the API response is not HTTP 200. A 402 response is a quote. Neither example authorizes payment.

```sh
curl -q --fail-with-body -sS https://api.creatordeskai.com/v1/verify-live-state \
  -H 'Content-Type: application/json' \
  --data '{"target_url":"https://example.com/","preset":"http_healthy","checks":[{"type":"output_contains","expected":"Example Domain"}]}'

curl -q --fail-with-body -sS https://api.creatordeskai.com/v1/verify-live-state \
  -H 'Content-Type: application/json' \
  --data '{"target_url":"https://example.com/","preset":"http_healthy","checks":[{"type":"output_contains","expected":"VLS_EXAMPLE_RELEASE_MARKER_7B4F9"}]}'
```

Read the JSON `verdict` even when curl succeeds. Expect `PASS` for “Example Domain” and `FAIL` for the absent release marker. On `HALT_AND_RECHECK`, the evidence is inconclusive. Resolve the gap before proceeding. If the target or network changes, treat the observed response as authoritative. See the [machine-readable proof](evidence/verify-live-state.json) for what was observed and what is not proven. Customer receipts are private by default.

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

## Review a draft before handoff (opt-in SDK workflow)

This source checkout adds a host-controlled workflow for one job, drafting two facts from the [Agent Repair Loop manifest](https://creatordeskai.com/repair-loop/product.json). The workflow command is a 1.1.0 SDK candidate pending npm release. The published 1.0.0 bridge and the GitHub Action do not run it.

Try the offline fixture with Node 20 or later from this checkout. Read both numbered lines and the rules below before running the scripted approval.

```sh
request='1. Quote the published repair rule.
2. State whether the free demo requires an account.'
draft='{"quote":"Do not call work done until independent evidence meets the declared checks.","accountRequired":false}'
printf 'APPROVE\nduring %s\nafter %s\n' "$draft" "$draft" | node index.mjs workflow "$request"
```

The expected fixture result is `FIXTURE_MATCH`, `done:false`, exit 1. After installing a local tarball, use `verify-live-state workflow "$request"` instead of the Node command. With no subcommand the bin still starts the MCP bridge.

1. **Before** — The trusted host supplies the original request independently, exactly as above. Review the preview, including the full quote at `/rule` and Boolean false at `/free/account_required`. Only the operator controls stdin and approval. Appending a third line, `3. Send the release note.`, keeps that obligation visible and blocks completion. Other wording is unsupported. This command cannot infer missing requirements from prose.
2. **During** — Enter `during ` followed by the JSON draft. Try changing false to true. A wrong draft pauses review. With matching evidence you may correct it with another during line, up to three checkpoints in total. Each live checkpoint reads again.
3. **After** — Enter `after ` followed by the final JSON draft. Final review reads again and reports evidence and delivery separately. Withhold the draft unless the single final result has `done:true` (exit 0). Use only its returned draft. Missing fields, changed facts or unsupported work block handoff. Exit 2 indicates invalid input or approval. Nothing sends, publishes or deploys.

**Optional public reads** require appending `--live-free` after the request and separately typing `APPROVE FREE` after review. Each review makes one direct manifest GET and one anonymous Verify v1 POST with two fixed checks (literal text and JSON value). Budget up to four free checks. No draft, key or original request is sent. Quota, payment challenges and unavailable evidence stop the run. Verify does not echo the operands, so the host also compares the two exact source fields. It requires a new receipt within the request window and a review lasting at most 30 seconds. Clock skew or unsupported JSON encoding can block review. This checks public responses at observation time. It cannot establish authorship, publication or delivery, and does not independently verify a signature.

In a trusted host, import `prepareWorkflow` from `@creatordeskai/verify-live-state/workflow.mjs`. Pass the original text, ordered IDs `['quote','accountRequired']` (append `'email'` for the third line), and mode `'fixture'` or `'live'`. Show the frozen `job.preview` and call `job.start(job.preview)` only after explicit approval. Await `job.checkpoint(draft)` and then `job.finish(finalDraft)`. Keep this object, the runtime and the release decision outside the model's control. Give the worker only the drafting task. A fresh run needs fresh approval. This is in-memory enforcement in your own application only.

### SDK release check for maintainers

Keep the Marketplace Action, remote MCP registration and default bridge identity at their existing versions. The npm package version covers the added local command only.

After review and explicit release approval, run `node --test tests/*.test.mjs` and `npm pack --offline --ignore-scripts` from the approved tree. Check the archive against the reviewed digest and install that tarball in a clean directory with scripts disabled. Run the fixture above and confirm the default bridge still lists only the two verification tools. Stop if the archive differs or if 1.1.0 already exists.

An authorized npm maintainer can then publish the verified tarball with public access using the existing package policy. Confirm the registry version, integrity and clean installed fixture before updating installation guidance. This SDK release does not require a Marketplace release or a service deployment.

### Linux-only local fixture review (development candidate)

The trusted host may opt into `prepareLocalFileWorkflow` from `workflow.mjs`
to test a synthetic file it explicitly created and selected. Use a dedicated
private directory created by the host with the `/tmp/verify-local-` prefix
and a simple filename. Supply the approved SHA-256 separately from the worker's
answer. Only regular, process-owned single-link files up to 64 KiB are read.
The original request must be exactly
`1. Include the exact approved SHA-256 of the selected local fixture file.`.
A second numbered line, `2. Send the release note.`, is always unsupported.
 
Use the exact preview for approval; await the `start`, `checkpoint` and
`finish` calls. Each stage independently reads the selected local file;
the final result reports the matching evidence separately from the supplied
candidate answer. Network requests are never made. A correct local fixture
returns `LOCAL_FIXTURE_MATCH`, `done:false`, not a real completion or a signed
remote receipt. A missing, changed or unverified file blocks the check.
No arbitrary user-file selection, directory scan, authorship, access grant,
or proof of a file creation event. Do not use this fixture utility as a
filesystem sandbox against a malicious local actor. The existing CLI and MCP
bridge do not run the local fixture workflow. This increment is not yet released.

### Host-supplied order fixture review (development candidate)

`prepareOrderWorkflow(original, ids, options)` in `workflow.mjs` applies the
same before/during/after decision loop to a synthetic host-supplied order export.
The host supplies a literal CSV string, `syntheticFixture:true`, approved
`orderIds` (array of unique IDs), `rowCount`, `currency:'USD'` and exact
two-decimal `total`. The original request is exactly the numbered list:

1. Include the exact approved order IDs.
2. Include the exact approved order count.
3. Include the exact approved order currency.
4. Include the exact approved order total.

Use IDs `['orderIds','rowCount','currency','total']` in this order. An optional
fifth line, `5. Send the release note.`, with ID `email` is unsupported.
The host reviews the frozen plan and explicitly approves it before beginning.
The candidate answer is separate: `orderIds` is the sorted comma-joined ID list,
`rowCount` is an integer, `currency` is USD, and `total` is an exact decimal
string. Only the unquoted `order_id,currency,amount` header and up to 100 rows of
the documented uppercase ID/USD/two-decimal dialect are supported. No arbitrary
CSV, Excel, real payment/settlement or live order database. The source string is
sealed for this fixture; rechecks are deterministic re-parses, not fresh live
observations. Matching source cannot fill in missing output for the worker.
No network, file reading or transmission. All matches are `FIXTURE_MATCH`,
`done:false`. This is an opt-in SDK host API, not a consumer app or new
MCP/CLI default. This increment is not yet released.

#### Per-order amount review (development candidate)

An aggregate total can match even when individual order amounts were swapped.
For that stronger check, the trusted host supplies the complete approved
`orderAmounts` array (for example `['B=0.20','A=0.10']`) in options.
Add the exact fifth line `5. Include the exact approved amount for every order ID.`
and fifth ID `orderAmounts`. Candidate `orderAmounts` is the sorted,
comma-joined string `A=0.10,B=0.20`. Every approved order must have exactly
one amount and the per-order sum must equal the approved total. If supplied,
the detailed criterion cannot be omitted. For detailed plans the optional
unsupported email obligation moves to line six. The four-line aggregate
plan does not verify individual amounts. All outcomes remain fixture-only.

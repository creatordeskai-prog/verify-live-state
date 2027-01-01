# Verify Live State

[![MIT license (repository source)](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE) [![npm release 1.0.0](https://img.shields.io/badge/npm%20release-1.0.0-CB3837.svg)](https://www.npmjs.com/package/@creatordeskai/verify-live-state/v/1.0.0)

The license badge describes this source tree; the npm badge links to the verified published 1.0.0 release, not a claim about the version in this source tree.

Give AI agents a way to check their work before saying “done.”

- **Before:** define what counts as done and the observable evidence that would prove it.
- **During:** check public HTTPS evidence at important checkpoints. If it does not match, investigate, correct the work within its authorized scope, and check again.
- **At the end:** verify the result against the original requirements before reporting completion.

Verify Live State checks AI task claims against evidence, returning scoped verdicts and signed receipts. Independent external checks cover supported public HTTPS pages and JSON endpoints; deterministic checks of supplied material confirm only that material's consistency. A compatible AI or workflow must be configured to call the tools at those checkpoints. It cannot verify every kind of task, access private evidence, or authorize separate actions.

## Start here

[Open the no-install checker](https://verifylivestate.com/verify/check/) and choose **Example: AI told the truth**. It checks whether `https://example.com/` loads and contains the exact words `Example Domain`. The same page could load and still lack the text you requested. This is a scoped public-page check, not proof of a whole task.

| What do you need? | Where to start |
| --- | --- |
| Check for specific text on a public page | [Compare two REST results](#reproduce-the-live-check-without-paying) using curl. The same HTTP 200 page can pass one check and fail the other. |
| Check a release after deployment | Use the published corrected Action v1.0.1. [Release gate and migration notes](#github-actions-cicd-gate) with a marker from your build. |
| Connect an agent with Streamable HTTP | Add the live free public MCP server at `https://api.creatordeskai.com/mcp/verify-live-state`. Use the separate authenticated shared endpoint for owner-scoped receipts. |
| Connect a client that launches a local process | Use the [npm bridge v1.0.0](https://www.npmjs.com/package/@creatordeskai/verify-live-state/v/1.0.0) below with Node.js 20 or newer. It exposes only `verify_live_state` and `verify_receipt` and contacts the shared server in the published 1.0.0 version. The unreleased source checkout uses the dedicated public endpoint for anonymous checks. |

The dedicated public endpoint also supports optional task accountability contracts (versions `accountability/1`, `accountability/2` and `accountability/3`); your host must call the tools and decide whether to continue. It does not grant private-account access.

For agents choosing a verification route, use the [machine-readable first-check example](examples/agent-first-check.json). It shows one free public check and when to stop without paying. It is guidance, not a hosted endpoint or a release authorization.

## Task accountability and optional learning

The live public MCP supports `verify_start_task` and `verify_finish_task`. Define planned claims before work; at finish, submit the evidence against those claims. Missing or self-reported evidence is not independent confirmation. Supplied quotes, numbers and structured data are checked only for their stated consistency; a supplied action receipt does not independently prove an email was sent, a file was saved, or a private action happened.

Choose `version: "accountability/3"` to use optional learning. At **start only**, a human-controlled client may include the fixed `accountability_lessons` codes it has chosen to retain. Verify returns a pre-task honesty checklist as advice. Finish returns a bounded `lesson_learned` summary inside the signed accountability receipt. These lessons do not change evidence requirements, authorize actions, or change verdicts. A client may let the human keep, delete or reuse them; Verify maintains no server learning profile or automatic carryover. Lesson codes are not included in public share links. Do not send private records, credentials or free-form personal details.

Check the live remote's tools/list schema for supported inputs before use. The host still needs to enforce completion outside the model; this is not mandatory enforcement. The published npm 1.0.0 bridge exposes only the two verification tools, not the start/finish contract. No private-account connectors are enabled.

## Prove it before you say done

[Make your AI prove it: universal Verify rules pack](docs/verify-rules.md). Copy one opt-in START → WORK → END → LEARN instruction block into a supported ChatGPT, Claude, Gemini or agent configuration. It guides behavior; no connector, private-data permission or automatic enforcement is installed by pasting it.

[Copy the AGENTS.md, CLAUDE.md or Cursor rule](docs/prove-it.md) into your project. Keep the complete original requirements, inspect the environment before acting, and show fresh, scoped evidence before calling any item done. A prompt does not install or enforce Verify: your host must actually run supported checks and make the release decision.

## Connect with MCP

[Try the npm bridge evidence path](https://verifylivestate.com/for/npm/?utm_source=npm) to compare a scoped public check before choosing a client. This source candidate does not change the verified published npm 1.0.0 release or its installation command.

```sh
npx -y @creatordeskai/verify-live-state@1.0.0
```

This command starts an MCP stdio server, not a standalone verification command. For a client with a command-and-arguments configuration, use `npx` as the command and `["-y", "@creatordeskai/verify-live-state@1.0.0"]` as the arguments. Set optional `VLS_API_KEY` securely in the client environment for authenticated requests. See the [client-specific setup instructions](https://verifylivestate.com/verify-live-state/developers/#install).

To run from this repository instead: `npm install --ignore-scripts && node index.mjs`. This source candidate uses the dedicated public MCP for anonymous calls; supplying a valid developer key retains the authenticated shared endpoint. No automatic fallback, payment, or private-account access. The npm release is unchanged.

The two stdio bridge verification tools are `verify_live_state` and `verify_receipt`. Anonymous access is free for 15 checks per IP per UTC day; a free GitHub-verified developer key gives 100 checks per UTC day. The bridge never pays an x402 quote.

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

Verify the exact public release marker after deployment, before your workflow reports completion. [Try the GitHub Actions evidence path](https://verifylivestate.com/for/github-actions/?utm_source=github_action) before configuring the published Action.

The published Action v1.0.0 has a false-pass defect. Do not rely on it for a completion decision. The [published v1.0.1 release](https://github.com/creatordeskai-prog/verify-live-state/releases/tag/v1.0.1) fixes this. The [tagged acceptance run](https://github.com/creatordeskai-prog/verify-live-state/actions/runs/52236227963) passed its positive and negative checks. Use v1.0.1 or pin an independently reviewed fixed commit. See [release notes](docs/action-release-v1.0.1.md).

Place this step **after your deployment step**. Replace the URL with your public release or health endpoint. The action runs on Node 24 and uses its built-in fetch. No npm install is needed for the action. Pin the action to a reviewed commit SHA in production.

```yaml
- uses: creatordeskai-prog/verify-live-state@v1.0.1
  id: verify
  with:
    target_url: https://your-app.example/health
    preset: http_healthy
```

For a private receipt, pass `api_key: ${{ secrets.VLS_API_KEY }}`. A GitHub-verified key provides 100 free calls per UTC day, while an anonymous call uses the 15-per-IP daily allowance. A quota response or network failure stops the step without payment. For an independently known release marker, set `checks_json: '[{"type":"json_path_equals","target":"/release","expected":"approved-release-id"}]'` instead of a preset. The expected ID must come from your build output, not the live page being checked. Outputs are `verdict`, `receipt_id`, `receipt_url`, and `canonical_sha256` (empty for non-JSON). Default `fail_on_halt: 'true'` fails both FAIL and HALT_AND_RECHECK. Set `fail_on_halt: 'false'` only for advisory use when a later step explicitly handles HALT_AND_RECHECK. An advisory exit is not a PASS.


### Share a public proof badge in a PR (reviewed source candidate)

The new `public_proof: 'true'` input requests optional public proof links for anonymous checks. The existing v1.0.1 release and its four outputs are unchanged. Use a reviewed commit that includes this change; the new outputs require the server feature to be available. They are empty if unavailable, malformed, or when `api_key` is supplied. A badge reflects the scoped observation, not proof of every task or deployment. Only share evidence you intend to make public.

```yaml
# Add public_proof: 'true' under the existing check's with: block.
# After the check, and only on a trusted repository workflow with PR write permission:
- name: Comment public proof
  if: ${{ always() && github.event_name == 'pull_request' && steps.verify.outputs.badge_markdown != '' }}
  env:
    GH_TOKEN: ${{ github.token }}
    PR_NUMBER: ${{ github.event.pull_request.number }}
    PROOF_BADGE: ${{ steps.verify.outputs.badge_markdown }}
  shell: bash
  run: printf '%s\n' "$PROOF_BADGE" | gh pr comment "$PR_NUMBER" --body-file -
```

Grant `pull-requests: write` only to the job that needs to post. Do not use `pull_request_target` to execute untrusted PR code or place output expressions directly in shell scripts. The comment step is optional; FAIL and HALT still stop the verification step by default. The consumer chooses whether to publish the link. Proof URLs may expire; inspect the proof page for its verification status and scope.

## README badge

Add this after you wire Verify Live State into your repository. It shows adoption, not a current PASS.

```markdown
[![Verified with Verify Live State](https://img.shields.io/badge/Verified%20with-Verify%20Live%20State-167D68.svg)](https://verifylivestate.com/)
```

For live GitHub Actions run status, install the [verification workflow example](examples/github-action-verify.yml), then [create a workflow status badge](https://docs.github.com/en/actions/how-tos/monitor-workflows/add-a-status-badge) in your repository.

## Local agent tool examples

- [Task accountability without a URL](examples/accountability-v1/README.md): runnable accountability/1 start/finish example with synthetic file and email claims. Default offline; explicit opt-in tests public MCP response. Self-reported and missing evidence remain unverified; no private access or automatic completion.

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

Keep the Marketplace Action release independent of the npm package. The current source changes the anonymous bridge destination; inspect the dedicated remote registration separately before any authorized publication. The 1.1.0 package is an unreleased source candidate.

After review and explicit release approval, run `node --test tests/*.test.mjs` and `npm pack --offline --ignore-scripts` from the approved tree. Check the archive against the reviewed digest and install that tarball in a clean directory with scripts disabled. Run the fixture above and confirm the default bridge still lists only the two verification tools. Stop if the archive differs or if 1.1.0 already exists.

An authorized npm maintainer can then publish the verified tarball with public access using the existing package policy. Confirm the registry version, integrity and clean installed fixture before updating installation guidance. This SDK release does not require a Marketplace release or a service deployment.

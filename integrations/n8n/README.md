# Verify Live State for n8n — local review candidate

Made by Creator Desk AI, the service maintainer. This AI-assisted candidate is unpublished. It calls the existing public Verify REST API exactly once per input item, only when the user runs the node. The output is the API's reported scoped verdict and receipt reference, not independent validation of the receipt signature or proof of other work.

## Try Verify Live State directly
- [Standalone free checker](https://verifylivestate.com/verify/check/): run a public check in your browser.
- [Separate $10 prepaid REST-only key](https://verifylivestate.com/verify-live-state/developers/#prepaid-key): 1,500 REST checks for $10 one-time; not required for the standalone checker and not supported by this integration or MCP.

This integration uses the anonymous free REST baseline only. It does not accept the prepaid key, initiate purchases, or fall back to a paid request.

## Configure
- Public HTTPS URL: final public address such as `https://example.com/`. No query, fragment, embedded credentials or private information.
- Text Contains: `Example Domain` to check a literal independently known text expectation.
- JSON Pointer Equals: `/release` and `"release-42"` for a string; `true` for a Boolean; `42` for a safe integer. Numeric fractions and exponents are intentionally rejected locally to avoid precision loss.
- Use only non-sensitive public expected values. One accepted request consumes a free check (currently 15 per IP per UTC day). No credentials, hidden payment, payout, or private checks. Rate limits are shared with other calls; non-200, timeouts and malformed responses throw; no automatic retry or fallback. Disable n8n Retry on Fail; a workflow can itself choose to retry, which may consume additional free checks. Keep failed outputs out of any success path.
- Gate downstream operations on `verdict === 'PASS'`. FAIL and HALT_AND_RECHECK are not positive confirmations. Anonymous receipt URL does not confer access.

## Local build and test before publishing
Use the official `@n8n/node-cli` with `npm install`, `npm run build`, `npm run lint`, and `npm run dev`. Test an inactive workflow (manual trigger > Verify Live State), with explicit user-supplied public evidence only. Local n8n 2.50.22 CLI executed two deliberate inactive fixtures: invalid HTTP URL rejected before transport; one live anonymous HTTPS example PASS. No cloud-hosted execution test has been claimed. Direct API docs: https://verifylivestate.com/verify-live-state/developers/ and https://verifylivestate.com/install/.

## Publication gates
Current official guidance: https://docs.n8n.io/connect/create-nodes/deploy-your-node/submit-community-nodes.md and https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines.md. Verified nodes require a public source repository, MIT license, no runtime dependencies, GitHub Actions npm provenance, approved npm publisher, then Creator Portal submission and review. Repo and directory metadata are proposed and must match the actual final repository and commit before publishing. Run current official node CLI linter/scanner first. Configure trusted publishing or approved secret workflow in npm using owner authentication; never print secrets. Do not run the release script until explicitly approved. No npm publication or Creator Portal submission has happened.

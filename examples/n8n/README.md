# n8n verification examples

## Start here: public page evidence gate (manual dry run)

Download [verify-live-url-before-client-email.json](./verify-live-url-before-client-email.json) and import it into an existing n8n workspace using the workflow menu **Import JSON** (older versions: **Import from File**). Keep the workflow inactive and execute manually. It uses only built-in Manual Trigger, Code, HTTP Request, and No Operation nodes; no community nodes, credentials or AI model required. No actual email or other external action is included.

1. Open **Choose public check**. The default is https://example.com/ and the exact public words `Example Domain`. Run it unchanged first. To check your own public page, edit only the two constants `target` and `words`. Use a simple lowercase canonical HTTPS host/path with trailing slash where applicable, no query, fragment, credentials, IP, private path or secret. The example's intentionally narrow lexical validator does not replace the server's DNS/SSRF safety. Only use public text; do not paste an AI conversation, email, phone number or private data.
2. **Check the public page** sends one anonymous REST POST to `https://api.creatordeskai.com/v1/verify-live-state`: status 200 and one literal output_contains check. The free limit is 15 anonymous checks per IP per UTC day; use only within your existing n8n account's plan and allowance. It does not call x402 or the shared/held MCP connector. No redirect, retry, authentication or payment fallback.
3. **Stop unless fresh verified PASS** checks response HTTP status, JSON shape/media type/duplicate names, exact target and phase, receipt reference and recent observation time tied to run, both required rows and consistent verdict. FAIL or HALT_AND_RECHECK, invalid/missing evidence, HTTP 402/429/other errors, malformed/wrong-target/stale results or transport errors stop here rather than continue. 402 is payment required, never success; no payment is attempted.
4. Only the fresh matching provider PASS reaches **PASS - human review only**, a No Operation node. It outputs a verdict and receipt reference, not a claim of independent cryptographic signature verification. No email is read or sent, no booking/file/private account checked, no task completion or external action certified. Public text that appears after JavaScript may not be visible. A human still reviews the separate task and recipients before any separate action. Do not attach an irreversible action or configure continue-on-fail after this gate without a reviewed approval policy.

The template keeps success/error/manual execution-save settings off, but your n8n host may retain operational logs. Never include secrets. Imported workflow JSON and exact Code node logic are tested with offline fixtures; no claim of a real n8n account import/execution, host compatibility beyond documented built-in nodes, or production deployment until separately verified.

## Legacy drift example (not part of this release)

[pre-action-drift-before-x402-payment.json](./pre-action-drift-before-x402-payment.json) is an older, unchanged dry-run design for a public offer manifest. It calls the shared MCP route and is subject to endpoint availability/review; it is not recommended as a payment gate or validated by this change. It never signs or moves funds. A manifest is not a quote or transaction authorization. Start with the REST public-page example above.

## Test locally

From the repository root: `node --test tests/n8n-public-gate.test.mjs`. The test reads the exact import JSON and executes both embedded Code node programs with deterministic fixture inputs and a mocked n8n accessor. No network or dependencies. A future authorized manual import and one free public test in an actual n8n workspace is the remaining host-integration gate.

n8n official references: [Import/export](https://docs.n8n.io/build/manage-workflows/export-and-import.md), [HTTP Request node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest), [Code node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.code/).

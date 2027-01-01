# Verify Live State Power Platform connector — owner-publisher draft

**Not certified, not published, not imported or tested in Power Platform.** Creator Desk AI owns the underlying service; Microsoft specifies the [verified publisher route](https://learn.microsoft.com/en-us/connectors/custom-connectors/submit-for-certification), not an independent-publisher PR. No account enrollment, identity attestation, payment or certification request is made by this draft.

The Swagger 2.0 definition is a starter for importing a single anonymous REST action, Verify public page text, into a custom connector and solution. It points only to `https://api.creatordeskai.com/v1/verify-live-state`. It has no OAuth, private-account checking, payments or MCP key access. The free public checks are limited to 15/day/IP; this connector uses anonymous free calls only. Microsoft license/environment requirements are separate. Do not start paid subscriptions or add payment details for testing.

## Intended action

1. Supply an approved public HTTPS page URL and literal text predicate, for example:

```json
{"target_url":"https://example.com/","phase":"final","checks":[{"type":"output_contains","expected":"Example Domain"}]}
```

2. In the test flow, condition on the *verdict*, not HTTP status. Continue only when all intended conditions are covered and the verdict is PASS. FAIL means a scoped condition failed; HALT_AND_RECHECK means no conclusion. Errors/402/429 stop. Use no automatic retries on failure, payment or quota limits. Do not submit private data, credentials, private/internal hosts, or sensitive public text. Receipt links do not grant access and are not proof of the entire task.
3. Repeat a negative control with expected text `VLS-PowerPlatform-negative-control-20270101`. The actual response must be FAIL even if HTTP200.

## Evidence

January 1 2027 UTC, free anonymous direct REST call against example.com returned HTTP200 PASS, receipt `vls_a79669008dac87e2699f3b21c1d5df72` (04:49:27.671Z); negative control HTTP200 FAIL `vls_8eeb91d6d6f8752e36101195f6a268a4` (04:49:29.771Z). This confirms the public REST request and response contract, not actual Microsoft connector execution. The draft is intentionally narrower than the full public API: no arbitrary JSON typed values, no paid key, no private receipt lookup, no unsupported host/platform guarantees.

## Remaining owner/publisher requirements

Follow Microsoft's [prepare connector files](https://learn.microsoft.com/en-us/connectors/custom-connectors/certification-submission) and [verified publisher certification](https://learn.microsoft.com/en-us/connectors/custom-connectors/submit-for-certification). Creator Desk AI must use the correct Partner Center Seller account, valid Entra email, Microsoft 365 and Copilot enrollment and owner verification; no credential or identity step may be impersonated. In an authorized Power Platform environment, import the definition into a custom connector inside a solution, validate using Solution Checker, actually test PASS/FAIL/HALT handling in a test flow, export genuine connector and flow solutions, prepare intro.md, run package validator and submit the solution-generated package via SAS URI and Partner Center. Do not hand-build or manipulate exported solution archives. No paid resources may be provisioned without explicit spending approval. Connector draft generated with AI assistance for the API owner.

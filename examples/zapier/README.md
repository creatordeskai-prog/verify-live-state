# Zapier: public evidence gate in one Code action (draft guide)

**Not a published Zap, not an installed integration, not a proof of private actions.** No Zapier workspace, account creation, paid feature or Verify live call was used to build this guide. Offline tests run locally with no dependencies or network. This is distinct from the n8n and Make examples.

## Plan and no-spend gate first

Zapier's official Free plan allows two-step Classic Zaps (one trigger + one action); multi-step Zaps, Webhooks and Filters are paid features. The official Code by Zapier documentation currently lists a 1-second standard runtime on Free vs 30 seconds on Professional/Team. The public check may take longer than 1 second, so do not promise that a live Code check works on Free. Do not start a trial, upgrade, enable extended runtime, purchase tasks, allow overage, or use Webhooks/Filter/MCP/SDK to route around that restriction. Use the offline test if the existing account's current included entitlement and runtime cannot cover one call without spending. Do not activate or publish a Zap in order to test it.

## Existing eligible workspace: copy-ready manual action test only

1. In an existing Classic Zap editor, create or use an isolated **unpublished draft** with an existing harmless test trigger/sample. Do not enable a schedule, live webhook or any external action; leave it off. Do not connect accounts or embed credentials. Disable Autoreplay and any custom error handling that resumes/retries; verify no scheduled replay and do not replay failed steps. Zapier documents Autoreplay, and Code rate limits can hold runs; actual host behavior and plan entitlement have not been tested here, so keep this as draft/manual and do not use an automatic trigger until separately reviewed.
2. Add **Code by Zapier** as the single action, choose JavaScript. Copy the complete text of [code-step.txt](./code-step.txt) into the code field. Do not map incoming AI messages, private fields, webhook inputs, credentials or tokens. The two constants are intentionally operator-approved literals.
3. Default check: target `https://example.com/`, words `Example Domain`. If later changing the public check, edit those two constants together and review the target: exact canonical public HTTPS URL without parameters/fragment/credentials/private paths, and short literal public words (no phone, email, token, passwords or files). The server applies public DNS/SSRF controls; the lexical check is not a complete network safety system.
4. The code issues one anonymous request to fixed REST endpoint `https://api.creatordeskai.com/v1/verify-live-state`, not MCP or x402. Headers Accept and Content-Type application/json; timeout at most 12 seconds in code, no redirects, no auth, no retries, no other external call. Host's shorter runtime may terminate before code can return; that's a halt, not evidence. No payment is attempted. The approved body for the default is:

```json
{
  "target_url": "https://example.com/",
  "phase": "final",
  "checks": [
    {"type":"url_status","expected":200},
    {"type":"output_contains","expected":"Example Domain"}
  ]
}
```

5. Only if existing included plan/quota and timing are verified sufficient, click **Run Code** once in the editor, not publish. Free Verify limit: 15 anonymous checks per IP per UTC day; Zapier host quota/credits separate, including shared IP limitations. Stop on 402 (payment required, no payment), 429 (quota/rate limit), network/timeout or any unavailable/malformed response. Do not repeatedly test a held/limited run. Do not add payment credentials, enable extended runtime or subscribe. 
6. The single successful output is a scalar object with verdict PASS, ready_for_human_review true, action_performed false, target, time, receipt reference and count. The code throws/returns no onward evidence item for FAIL or HALT, malformed/non-200, stale, missing/contradictory status/rows, wrong target/phase/receipt, response origin mismatch, oversize or invalid raw JSON and duplicate names. It checks the provider response bound to this direct request and current run. **PASS qualifies human review, not permission to act, not a claim that every task finished, and not independent cryptographic verification of the receipt signature.** The anonymous receipt reference may be private/non-reopenable.
7. End the draft at this Code action. No email, file, booking, login, purchase, payment, publication, social action, or subscription. Do not add filters on Free: Filters/multi-step require paid plans. If an existing eligible paid plan later has an approved operational workflow, independent X402/owner review must confirm actual host error/replay behavior, and any distinct downstream action must have an explicit approval gate. A green Zap run alone does not prove a Verify result; never bypass or swallow errors. Do not configure a fallback that calls the action.

## Offline proof (safe on any plan, no Zapier account)

From the SDK repository:
`node --test examples/zapier/code-step.test.mjs`

Tests read and execute the exact copy-ready code script with a mock fetch, fixed clock, synthetic raw response bodies, web and Node-style streaming fixtures. Tests verify exactly one request and no payment/credentials, no redirect/retry, bounded response body, one scalar PASS review output and thrown errors for FAIL/HALT and HTTP/transport/format/provenance/freshness issues. No live queries or real Zapier calls; no Zapier import/execution claim. Actual Zapier Code environment fetch/body implementation, timeout, plan/quota, replay handling and host behavior remain release gates; fail closed if the runtime doesn't support bounded streaming and aborts. Never replace with unbounded response reads to get a PASS.

## Official references (reviewed Dec 25 2026)

- [Pricing/plans](https://zapier.com/pricing)
- [Free plan limits](https://help.zapier.com/hc/en-us/articles/32337438839565-What-s-included-in-Zapier-s-Free-plan)
- [Code by Zapier runtime limits](https://help.zapier.com/hc/en-us/articles/45405528551181-Using-Code-by-Zapier)
- [JavaScript Code actions](https://help.zapier.com/hc/en-us/articles/8496310939021-Use-JavaScript-code-in-Classic-Zaps)
- [Filters paid-plan rules](https://help.zapier.com/hc/en-us/articles/8496276332557-Add-conditions-to-Classic-Zaps-with-filters)
- [Replay/autoreplay](https://help.zapier.com/hc/en-us/articles/19220226086797-What-is-replay)
- [Webhooks by Zapier](https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier) (not used)

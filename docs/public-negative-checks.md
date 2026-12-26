# Did the old price really disappear?

An AI can add a new price while leaving the old one on the page. A check that only finds the new words can miss that. Verify Live State v1 already supports **literal absence** by setting `negate: true` on an `output_contains` check. You don't need a new endpoint, regular expression, or another AI's opinion.

Use one approved target and three checks in the **same request**:

1. HTTP status 200.
2. Find the exact new text.
3. Do not find the exact old text.

## Actual v1 request shape

This is an illustrative request, not a check of real prices on Example Domain. Replace the URL and both phrases with the public, non-sensitive text you independently approved before the work. Keep the canonical public HTTPS URL free of credentials, queries, fragments and private destinations. Do not send your entire chat.

```json
{
  "target_url": "https://example.com/",
  "phase": "final",
  "strict_bot_wall_fail": false,
  "checks": [
    {
      "type": "url_status",
      "expected": 200
    },
    {
      "type": "output_contains",
      "expected": "Price: $19.00 USD"
    },
    {
      "type": "output_contains",
      "expected": "Price: $24.00 USD",
      "negate": true
    }
  ]
}
```

The request above is also available as the [synthetic contract fixture](public-negative-checks.example.json). Send the approved JSON to the documented unsigned public endpoint **POST https://api.creatordeskai.com/v1/verify-live-state**. The route permits anonymous free checks; one request includes all three conditions. Only use approved free access. Stop on a payment challenge (402), quota/rate limit, network/protocol failure or unavailable evidence; never retry, add a key or pay automatically. This example makes no live request and reports no actual shop result.

Use the literal `negate: true` flag, not a negative regex workaround or homemade substring inversion on a missing value. The v1 parser defaults `negate` to false and `strict_bot_wall_fail` to false. Explicitly retaining `strict_bot_wall_fail: false` means a recognized access challenge remains unobserved, not an absence success.

## What the outcome means

| One complete eligible response from the specified target | Status 200 | New text present | Old text absent | Scoped result |
| --- | --- | --- | --- | --- |
| The new literal only, no old literal | PASS | PASS | PASS | Confirmed |
| Both literals | PASS | PASS | FAIL | Not found (the old literal still occurs) |
| Old literal only | PASS | FAIL | FAIL | Not found |
| Neither literal | PASS | FAIL | PASS | Not found (new text missing; absence alone never clears the gate) |
| Timeout, blocked redirect, truncated/partial body, invalid UTF-8 or recognized challenge | As observed or unknown | UNOBSERVED | UNOBSERVED | Couldn't check |

The v1 service reads the same direct response for all checks. For a complete eligible 2xx response, `output_contains` means case-sensitive UTF-8 raw response substring, and `negate: true` reverses a **known** predicate only. It does not reverse UNOBSERVED. With missing body evidence the old-text absence is still unknown, not PASS. The separate status 200 row rejects other HTTP statuses as suitable for this gate. On 401/403/404/429/5xx, missing/denied body, redirect/wrong target, partial 206, timeout, recognized wall or unusable response, withhold confirmation. Never claim that access failure proves old words disappeared.

This searches response characters, not the visible DOM, numeric amount, currency parsing, CSS, payment flow or meaning. “Price: $19.00 USD” may occur in a script, hidden markup, metadata, a different product or a longer string; the old literal may be encoded with entities or split across elements, formatted differently, or added by JavaScript after load. Even all three PASS prove only those literal conditions on the observed response at the recorded time, not that every customer sees the correct price or that an old price was removed from a rendered page, checkout, product database or another location. If your requirement is a rendered/JS value, specific product attribution, private price, or real checkout amount, report couldn't verify that requirement with this tool. Do not silently weaken it. Prefer a uniquely scoped release marker or separately supported typed JSON predicate when appropriate.

Recognized access challenges are handled by the current verifier; it is not a universal login/paywall/error-page detector. A trusted host should withhold a completion decision when it knows the response is an interstitial, wall or wrong representation, even if it includes the literals. No bypass, scraping behind a paywall, or browser login is authorized by this example.

## Host validation

Use the frozen approved request, then validate the returned actual scope: expected receipt identity/URL, canonical target, final phase, fresh UTC time in the current attempt, exactly three ordered rows (index 0 url_status; index 1 output_contains; index 2 output_contains), known statuses, aggregate verdict consistency, and actual status 200. Both output rows have the same type: distinguish them by original approved index/order, not by their type alone. Reject omissions, duplicate indices, wrong target/phase/time, reused/historical receipts and inconsistent rows. An aggregate PASS alone is insufficient for a careful host gate. If any row is unknown, the gate is not cleared. The actual public response does not echo each literal operand or negate flag; you must retain the exact request outside the model, and a copied summary does not independently prove which operands were checked. Authorized receipt signature validation is separate, and v1 commits to the server's normalized request with private scope. No claim of independent full operand binding from the summary alone.

The published GitHub Action v1.0.0 accepts `checks_json` and forwards the negation flag unchanged. Source at the [released tag's commit](https://github.com/creatordeskai-prog/verify-live-state/tree/db15c4953b34e1f2c29cfbaca26ad6616c28474d). An optional step for a trusted post-deploy workflow:

```yaml
- uses: creatordeskai-prog/verify-live-state@db15c4953b34e1f2c29cfbaca26ad6616c28474d
  with:
    target_url: https://your-shop.example/price
    phase: final
    checks_json: '[{"type":"url_status","expected":200},{"type":"output_contains","expected":"Price: $19.00 USD"},{"type":"output_contains","expected":"Price: $24.00 USD","negate":true}]'
    fail_on_halt: 'true'
```

Replace the reserved example URL before running. No secret or paid credential is used. The released action forwards the rows and fails on aggregate FAIL or HALT by default, including 402/429. Its released wrapper does **not** independently inspect each returned check row, check timestamp or verify a signature; use the REST response and a trusted scope validator if row-level gate enforcement is required. Never configure a trusted gate to permit unobserved evidence. This snippet neither deploys nor merges a PR or proves a deployment.

## Existing implementation source and offline test

The actual v1 [release PR #86](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/pull/86) merged at `ae6a2bc2a61e234ddc849a78674e4bd31bc0e82d`. Its [input schema](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/ae6a2bc2a61e234ddc849a78674e4bd31bc0e82d/src/vls/tools.json), [observe implementation](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/ae6a2bc2a61e234ddc849a78674e4bd31bc0e82d/src/verify-live-state.ts) and [v1 docs](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/ae6a2bc2a61e234ddc849a78674e4bd31bc0e82d/docs/verify-live-state.md) establish negation and unknown semantics. Both schema/evaluator blobs were unchanged in inspected factory main `51c58c2865068eb338bac64540608b1b7ccf1aef`. This is source verification of the released contract, not a new production HTTP test.

From the SDK checkout, run the documentation's **offline fixtures**:

```sh
node --test docs/public-negative-checks.test.mjs
```

Tests execute the SDK Action's actual forwarding function with intercepted responses and an independent small fixture evaluator reproducing the inspected v1 literal/negation rules. No fixture calls the network, consumes quota, pays or validates actual signatures. No new production evaluator is added.

If you already have authorized access to the reviewed factory source checkout and its dependencies built locally, you can also exercise the real existing evaluator without network using its injected reader seam. Run from that approved factory checkout:

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { observe, parsePlan } from './dist/src/verify-live-state.js';
import { sha } from './dist/src/storage/receipts.js';
const target_url = 'https://example.com/';
const plan = parsePlan({
  target_url, phase: 'final', strict_bot_wall_fail: false,
  checks: [
    {type:'url_status',expected:200},
    {type:'output_contains',expected:'Price: $19.00 USD'},
    {type:'output_contains',expected:'Price: $24.00 USD',negate:true}
  ]
});
const syntheticBody = Buffer.from('Price: $19.00 USD\nPrice: $24.00 USD');
const result = await observe(plan, undefined, async () => ({
  finalUrl:target_url, redirects:[], truncated:false, status:200,
  headers:{'content-type':'text/plain; charset=utf-8'},
  body:syntheticBody, bodySha256:sha(syntheticBody)
}));
assert.equal(result.verdict,'FAIL');
assert.deepEqual(result.check_results.map(r=>r.status),['PASS','PASS','FAIL']);
console.log('Synthetic old-text absence check correctly failed');
JS
```

The above optional command is documented from inspected real factory source, not executed by this SDK PR. It needs no deployed service, owner credential, paid API or external target call. No response format, v1 contract, production or pricing changes.

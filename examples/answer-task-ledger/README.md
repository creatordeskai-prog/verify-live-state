# Answer and task evidence ledger (synthetic host-side pilot)

This is a local experimental example, not a hosted tool, native connector, universal answer validator, or production Agent Repair Loop. It neither trains models nor forces them to call the gate. The host/application must enforce it. It uses no network, credentials, external actions, payments or private records.

## Three checkpoints

- **Before:** The host approves distinct required observations, their exact source and subject, expected values, freshness and private access scope. The ledger locks them, rather than allowing the model to rewrite the criteria after seeing results. Subjective preferences and inferences must be explicitly labeled.
- **During:** The host asks an independent adapter to observe each required objective. The adapter must be selected and controlled by the host, not an arbitrary callback supplied by a model. A self-report or unavailable source does not count. Bounded observations do not retry external actions. A duplicate observation does not fulfill another criterion. A previously observed contradiction remains a failure; a host may authorize a correction elsewhere and initiate a new separate run; this module cannot authorize or execute corrections.
- **At the end:** Every required objective needs matching, fresh evidence. Missing, stale, inaccessible or unobserved evidence halts; an observable mismatch fails. Subjective statements/inferences receive explicit labels, never factual certification. A PASS means the locked objective checks passed in this synthetic run; it does not certify the complete answer, a transaction, unrestricted private data, or every fact.

## Supported local fixture examples

| Kind | What is compared | Limitation |
| --- | --- | --- |
| Public fact | Exact scalar from locked source and subject | Synthetic adapter only; no live retrieval or public source authenticity established |
| Exact quote | Literal quote in selected source excerpt | Case-sensitive substring only; context, speaker attribution and meaning require separate criteria |
| Calculation | Host-computed exact integer or bounded base-10 decimal addition, subtraction, multiplication | Decimal operands supplied as strings up to six fractional places, canonical decimal result returned as string; no floating point or model-reported arithmetic |
| Private state | Authorized synthetic file/email/calendar record only | Final private-state verdict remains HALT even when a mock observation matches; no actual file, mail or calendar inspected |
| Subjective/inference | Explicit label in result | Not factual evidence, no factual PASS |

The host owns the adapter and timestamp. In-memory fixtures are trusted only for synthetic tests. The interface does not validate external signatures by itself. Never let an agent inject evidence with an "observed", "verified" or "signed" flag, host callback, private authorization flag or clock. Do not send private data, credentials, sensitive text, or private source URLs to any public verifier.

### Future public HTTPS VLS adapter (not implemented)

Reuse existing Verify Live State for a locked public destination and check. A real adapter must call the existing trusted endpoint, independently bind receipt to the approved target, check contract, verdict, timestamps and owner/scope, validate the actual signature against trusted public keys and verify that the response genuinely came from the service. A summary, bare receipt URL, model copy of a signed-looking string, or supplied boolean alone proves nothing. Public HTTPS evidence only establishes the specific observation, not real-world truth beyond the source, source authority, identity, or the completion of private transactions. When the receipt or its binding cannot be validated, return unavailable and HALT. No paid calls in this pilot.

Private file/mail/calendar adapters are explicitly deferred until host authorization, tenant-safe read access and evidence binding can be checked independently. Transactional/high-stakes decisions and real external actions remain out of scope.

## Reproduction

From repository root with Node.js:

```sh
node --test examples/answer-task-ledger/ledger.test.mjs
```

All tests are fixtures. No external proof, hosted change or payment is claimed. Requires trusted host integration and independent review before any product or release claim.

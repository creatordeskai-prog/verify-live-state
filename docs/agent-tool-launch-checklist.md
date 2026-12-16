# Agent tool launch checklist

Use this for one narrow tool at a time. Record evidence links, owners, timestamps (UTC), commit SHA and open blockers in the PR. A checked box means there is evidence, not just a plan.

| Gate | What to prove before advancing |
| --- | --- |
| 1. Demand | Name the exact job, buyer, and current workaround. Cite recent comparable paid use or concrete buyer interviews. Distinguish calls, unique/repeat payers, spend, reported revenue, QA, and incentives. Set an outside-pilot target and a repeat-use criterion. |
| 2. Scope, cost, and price | Give an input/output example and spell out what is not covered. Verify the marginal cost floor with representative inputs, including upstream charges, retries, hosting and payment costs. Size a capped free trial and set any price above the verified floor. Quote and settlement rules must match the docs; no charges or paid subscriptions without authorization. |
| 3. Isolate the build | Open a branch and reviewable PR. No secrets, unrelated files, or implied production changes. Reuse supported APIs. For public URLs, use the existing HTTP safety boundary, size/time limits and a defined error model. Don't accept credentials or execute third-party content. |
| 4. Prove behavior | Pin the test SHA and exercise the real entry point. Test positive, negative where meaningful, missing/ambiguous evidence, conflicting claims, outage/timeout, no-spend paths, and redaction. Run frozen contract and integration checks plus the relevant full CI suite. Get a second reviewer where practical. Log what didn't run. |
| 5. Live gate | Demonstrate at least one first-party live result that really answers the scoped task and one controlled negative. A deliberately wrong expectation is QA, not a real outage. If a live check is unavailable or can only abstain, call that a blocker and do not claim launch readiness. |
| 6. Free reproduction | Publish one short copy-paste command with a working sample and expected outputs, requiring neither wallet nor credentials where practical. Verify it anonymously. If an upstream free limit can stop the demo, document the exact no-spend behavior. |
| 7. Evidence and metrics | State what was observed, when, from which source, and what was not proven. Distinguish observed content, hashes and signed receipts; verify receipt access and redact secrets. Keep tests, self-payments and marketplace QA out of external sales and adoption metrics. |
| 8. Human install path | Agree on names and stable URLs. Align product page, README, schema, security/contact, free limits and pricing. Use a live example and a single next action. Add GitHub Action or n8n only when it fits the job naturally; test real installation or import before claiming support. |
| 9. Machine discovery | When the package fits, build, inspect and freshly install the pinned npm package; confirm package ownership/security. Publish only after release approval. Submit accurate Official MCP Registry metadata and verify discovery plus a sample call; verify Glama listing separately. Track submitted/approved/live as different states. |
| 10. Paid discovery (if needed) | An explicitly paid-only x402 URL must return an unsigned 402 without burning free-trial quota. Check exact price, chain, asset, recipient and discovery inputs before submitting to the directory. No payment just to prove a quote. Any separately authorized settlement is QA, never an outside sale. |
| 11. Distribution and adoption | Verify every published URL and install path as an outsider. Start with a relevant, permission-aware channel and a job-specific demo. Track outside first successful uses, return usage and legitimate purchases separately. Fix the biggest adoption blocker before adding more directories. |

## Release record

- PR / SHA / CI:
- Scope and cost evidence:
- Anonymous positive and controlled negative:
- Known limitations and stop conditions:
- Public docs, install and discovery links with verification time:
- Outside pilot owner, repeat-use goal and next check:

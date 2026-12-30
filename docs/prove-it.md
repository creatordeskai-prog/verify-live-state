# Prove it before you say done

Your AI can say a change is finished before the evidence shows it. Give it a requirement checklist **before** work and check the exact result **after** work. This guide is for public HTTPS pages and JSON endpoints. It does not install an AI connector, force a host to follow instructions, or verify private accounts.

## Copy into your project

For agents that read project instructions, copy this block into your existing `AGENTS.md` or `CLAUDE.md`; for Cursor, paste into a project rule in `.cursor/rules/` using the host's supported rule format. Keep your existing project instructions and do not replace their safety or authorization rules.

```text
PROOF BEFORE DONE

1. Before work, preserve the user's exact original request. List every
   requested item and write a concrete, observable condition for each.
   Freeze that checklist in a trusted project or host record. Confirm
   the exact checklist with the user before relying on it as a gate.
   If requirements change, get a new reviewed checklist; never silently
   remove, substitute, or weaken requirements. Keep unsupported items.
2. Inspect the actual environment and current state before making
   authorized changes. Do not assume a file, branch, or deployment exists
   from its name or from your own earlier message.
3. At important checkpoints and before saying an item is done, obtain
   fresh evidence independently of the worker's claims. Check the exact
   approved target and expected value. Derive the expected value from
   the approved requirement, not from the same live response.
4. Where supported and authorized, use Verify Live State's existing
   public REST check or GitHub Action for public HTTPS/JSON targets.
   Read the real result, not just HTTP 200, a successful tool call,
   or a cached receipt. Stop on a quota or payment challenge.
5. Report each original item, the check you actually ran, the observed
   result and its limits. For Verify, label PASS as Confirmed for
   that check only; FAIL as Not found when it was contradicted;
   HALT_AND_RECHECK as Couldn't check. No evidence means never Confirmed.
   Never claim a tool ran or a receipt exists unless observed.
6. If a check fails, repair only within existing authorization and
   perform a new check. If evidence is missing, unsupported, or the
   tool is unavailable, say Couldn't check and state what remains open.
   Never present partial proof as completion of the whole task.
7. Keep private data, credentials and receipt links out of public
   examples. This tool does not verify private emails, files, logins,
   bookings or private app actions. A prompt alone does not install
   or enforce a tool. A trusted host outside the model must enforce
   the completion gate when relied on for automated release decisions.
```

## Try one real public check without paying

Open the [no-install checker](https://verifylivestate.com/verify/check/) or use this existing REST operation. It asks whether the public example page returns HTTP 200 **and** contains the exact literal text `Example Domain`. A page is allowed to load without satisfying the exact-text requirement.

Run once with curl 7.76 or newer. Inspect both the HTTP code and returned JSON; do not follow redirects or send credentials.

```sh
curl -q --fail-with-body -sS --max-time 15 \
  --write-out '\nHTTP %{http_code}\n' \
  https://api.creatordeskai.com/v1/verify-live-state \
  -H 'Content-Type: application/json' \
  --data '{"target_url":"https://example.com/","phase":"final","checks":[{"type":"url_status","expected":200},{"type":"output_contains","expected":"Example Domain"}]}'
```

For a healthy unchanged example, expect `PASS` only if both checks are satisfied. If the page changes, the observed response is authoritative. A completed HTTP 200 API call can contain `FAIL` or `HALT_AND_RECHECK`; read the verdict, target, check results and receipt ID. If any requested item was not observed, it stays unverified. Stop on a non-200 response, exhausted free quota, timeouts or malformed/missing proof. A 402 quote is not a payment authorization. A returned receipt is not proof of an unsubmitted claim; do not claim a signature was independently validated unless you actually performed that validation. Customer receipts are private by default; a receipt identifier may be reported to its authorized owner without exposing a private link.

Free limits: 15 checks per IP per UTC day, or 100 per UTC day with a free GitHub-verified developer key. Never put a key into a URL, check value or public example.

## Enforce a release decision outside the model

Use the published corrected [GitHub Marketplace Action](https://github.com/marketplace/actions/verify-live-state) v1.0.1 for a CI/CD workflow. Do not rely on v1.0.0 for a release decision; pin an independently reviewed fixed commit instead. This example runs the same public check as a small demonstration; for a real release, substitute the independently approved public release target and exact required marker. Run after deploying the target, before reporting release completion. A deployment already performed is not rolled back by this step. Leave subsequent release-success steps dependent on the verification succeeding; do not bypass with continue-on-error or always-run success reporting.

```yaml
- uses: creatordeskai-prog/verify-live-state@v1.0.1
  id: verify
  with:
    target_url: https://example.com/
    phase: final
    checks_json: '[{"type":"url_status","expected":200},{"type":"output_contains","expected":"Example Domain"}]'
    fail_on_halt: 'true'
```

The action fails a FAIL or HALT_AND_RECHECK verdict with this setting. It does not authorize payment or verify any unspecified work. Review and pin its exact action revision for production. Read [action setup and outputs](../README.md#github-actions-cicd-gate). Keep the original checklist outside the model's control and retain all unverified items in your final report. Public webpage checks cannot confirm email delivery, private file edits, authentication, bookings, or the accuracy of a claim's meaning. It is fine to say Couldn't check.

For the live public task contract and optional learning checklist, see [Task accountability and optional learning](../README.md#task-accountability-and-optional-learning). This guide's public page example and the published Action remain separate from that remote contract.

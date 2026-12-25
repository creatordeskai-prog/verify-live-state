# Require live public text before the PR is cleared

This is a **copy-only workflow example**; adding it here does not install, run, deploy, merge or configure anything. The existing [GitHub Action](https://github.com/marketplace/actions/verify-live-state) is the general-purpose release gate; this separate example uses the supported anonymous public REST API, checks both HTTP 200 and a literal string, and validates that the response covers the two requested checks. It is deliberately stricter than merely trusting a top-level PASS. The older [JSON release example](github-action-verify.yml) covers a different check type; this example does not use MCP.

## Try a public, no-secret check

1. Copy [verify-public-text.yml](verify-public-text.yml) into your repository at `.github/workflows/verify-public-text.yml`.
2. In the repository settings for Actions variables (not secrets), set `VLS_PUBLIC_CHECK_URL` to `https://example.com/` and `VLS_PUBLIC_EXPECTED_TEXT` to `Example Domain`. This uses one anonymous free request. Use public values only.
3. Once the reviewed workflow file exists on your default branch, use its **Run workflow** button. A fresh successful observation prints Confirmed and exits 0. If the public text is absent, the job exits 1 with Not found. If the evidence is missing, invalid, stale, limited, unreachable, or the API requests payment, it exits 1 with Couldn't check. No automatic retries or paid fallback. Do not change the criteria based on the returned page text.

The exact Example Domain HTTP 200 + literal text check was separately observed PASS on December 25, 2026, receipt ID `vls_314eba4d73079c18f024c8454cf3d654` (11:47 UTC). That was a direct public Verify request, not a run of this workflow; anonymous receipts may not be reopenable. It proves the observed conditions then, not now. The workflow implementation's tests use offline fixtures. A later live run can differ.

## Require it after an existing preview job

In a reviewed PR workflow, add a reusable job like this. `preview` means an existing, trusted job that already makes the relevant preview public; this example performs no deployment and supplies no preview implementation.

```yaml
name: Release candidate checks
on:
  pull_request:
    types: [opened, synchronize, reopened]
permissions: {}
jobs:
  # preview: ... existing approved preview job, independently managed ...
  verify:
    needs: preview
    uses: ./.github/workflows/verify-public-text.yml
    permissions: {}
```

Set the two Actions variables to the owner-approved public preview URL and a literal expected marker from the approved requirements/build (not from the page being checked). This narrow reusable example is intentionally configured with owner-controlled repository variables, not arbitrary PR-supplied inputs. If the same variable points at a shared preview, run only when your trusted preview process isolates and identifies the current candidate; otherwise another candidate or old page could satisfy the check. Use a unique immutable build marker when verifying a specific release. A static text marker alone does not establish that a new PR was deployed.

Configure the required check using a trusted GitHub ruleset/workflow or branch protection plus mandatory review of changes to workflow files, CODEOWNERS and gate scripts. Do not let a PR author silently remove the gate, change the expected evidence, bypass required checks, or mark an upstream skipped/cancelled job as sufficient. The PR event runs the merge branch's workflow version; a local reusable workflow is not independently trusted if the PR can change it. For enforcement against untrusted authors, require the owner-reviewed workflow from a separately protected source/immutable SHA, and require an actual successful preview and Verify run on the current candidate. No privileged `pull_request_target`, no secrets inheritance, checkout of PR code, or use of untrusted PR metadata/artifacts is needed by this gate. See [GitHub's security guidance](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target) and [secure use reference](https://docs.github.com/en/actions/reference/security/secure-use). The developer must configure and verify their own merge policy; this sample cannot enforce it on its own.

## Scope and costs

One POST to `https://api.creatordeskai.com/v1/verify-live-state` with explicit `url_status` and `output_contains`. The expected text is a case-sensitive literal occurrence, not an AI judgment, DOM/visual comparison, or assertion about rendered JavaScript, hidden private files, sent email, bookings or source-code changes. The API returns signed receipts, but this anonymous sample validates the response shape, target, time, ordered status rows, and receipt reference; it does not independently verify the receipt signature or establish authorship or deployment. The current API does not echo check operands. Keep the request rules with your trusted workflow, never rely on an opaque receipt alone. Missing/malformed evidence, mismatched identity or stale result stops the job. No credentials or payment headers are used, and receipt IDs and text are not printed in CI logs. The anonymous allowance is 15 checks per IP per UTC day; shared runner IPs can exhaust it. GitHub-hosted runner usage follows your own plan; check minutes/quotas before choosing to install. The example uses no paid Verify API and triggers no deployment, merge, publication, or other integration in this repository.

Offline test command from this checkout: `python3 -m unittest discover -s tests -p 'test_public_text_gate.py' -v`.

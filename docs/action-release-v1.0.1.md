# GitHub Action v1.0.1 — fail closed on invalid completion evidence

**Release candidate.** The published v1.0.0 tag remains unchanged. Do not use
v1.0.0 as a release gate. This candidate updates the GitHub Action version,
not the npm package. The npm badge continues to identify its separate actual
published release.

## What's fixed

The Action rejects a reported PASS if the response is missing, malformed,
stale, does not match the exact requested target/check types, has an invalid
receipt ID or contradictory check rows, or conflicts with the aggregate
verdict. HTTP 200 alone is not confirmation. An HTTP error, redirect, quota
or payment challenge stops the check. It does not retry or attempt payment.
The existing default FAIL/HALT exit behavior stays fail-closed;
`fail_on_halt: 'false'` is advisory only.

It checks public HTTPS/JSON targets. It does not independently validate a
receipt's Ed25519 signature using the unsigned response summary, verify
private emails/files/account actions, or prove any unsubmitted claim.

## Upgrade after publication

Replace `@v1.0.0` with `@v1.0.1` (or the exact reviewed fixed commit SHA).
For a real release, use a build-derived expected marker and require the
verification check before reporting release success. No new paid plan is
required. The old tag must not be moved.

## Release gate

1. Verify exact candidate CI and X402 merge; confirm main contains the fix.
2. Create a new immutable tag v1.0.1 at the reviewed merged commit and publish
   a GitHub release with these notes. Select Marketplace publication for the
   existing Action listing. Do not publish npm or change the old tag.
3. Read back the tagged commit, release and Marketplace version, then test the
   tag in an isolated real workflow (positive and negative exact checks,
   no paid fallback). Promotion waits until this proof is recorded.

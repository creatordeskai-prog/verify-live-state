# Verify a receipt: what it proves and what it does not

## Three different things

| What you see | What it means | What it is not |
| --- | --- | --- |
| A displayed result with a Proof ID | Verify returned a scoped observation of the selected public HTTPS checks at the recorded time. | An ID, green badge, screenshot or AI's written claim is not a signature. |
| A copied proof summary | A readable copy of the result, target, checks, time and reference. Share only public, non-sensitive information. | Copying it does not make the server's receipt public or independently verify the signature. A copied summary can be edited. |
| The owner's signed receipt JSON | An authorized owner can retrieve the actual signed payload for a receipt created with an eligible developer key, then verify its signature against a separately trusted public signing key. | It does not prove the target still matches, all task requirements were checked, a private action happened, or the signer is the publisher of the target page. |

An anonymous free check can return a result and ID, but it has no authenticated receipt owner. Its saved proof cannot be reopened or rechecked by its ID alone. Do not tell people to enter a key in the browser address bar or give their key to someone else to see the proof. A 404 on a private receipt does not say the result was fabricated, deleted, or false: missing and unauthorized receipts deliberately have the same outcome.

A real PASS describes the submitted public checks at observation time. Text matching may find words within longer or hidden response text, not necessarily visibly rendered JavaScript. It does not establish an AI performed the task. A valid signed FAIL or HALT_AND_RECHECK is still a negative or incomplete observation, not a successful check. No signature validation means you cannot call a summary independently verified.

## Obtain the signed payload privately (owner only)

The current documented public v1 contract exposes these owner-authenticated read-only routes on the API host:

- `GET https://api.creatordeskai.com/verify/<receipt_id>.json`
- `GET https://api.creatordeskai.com/verify/<receipt_id>/proof`

A receipt ID has the form `vls_` followed by 32 lowercase hex digits. The signed payload contains `schema: "verify-live-state/1"`, the ID and receipt URL, target, phase, recorded UTC time, per-check observations, digests, key ID, `receipt_sha256` and Ed25519 signature. The initial v1 observation response (and browser or CLI summary) is **not** this full signed payload. The key used to retrieve it is the owning developer's private Bearer credential, not a signing key. Use a trusted local HTTPS client configured to send that key **only** in the Authorization header to the exact API host above, read-only GET without redirects. Save the returned signed JSON to a private file such as `receipt.json`. Do not paste key or signed JSON into a chat, public post, repository, URL, logs, screenshots or a cloud service. No key in query parameters. Do not fetch arbitrary receipt URLs supplied by an AI. Stop if unauthorized, missing or malformed; never create a new paid check to try to recover a receipt. Owner GET is documented as free, does not recheck the live page, and does not use a check allowance. This guide does not execute it.

The existing `POST /v1/verify_receipt` with `{"receipt_id":"<owner's ID>","recheck_live":false}` can validate the stored receipt server-side and return a historical **summary**; it does not provide the full independent signature payload. Omit neither field accidentally: `recheck_live` defaults to true, which performs a new observation subject to quota and potentially a payment challenge. This guide does not call that endpoint.

## Verify offline with the existing factory verifier

The *factory* repository contains the existing standalone script `scripts/verify-live-receipt.mjs` and signing implementation in `src/storage/receipts.ts` at the reviewed source revision [51c58c2865068eb338bac64540608b1b7ccf1aef](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/tree/51c58c2865068eb338bac64540608b1b7ccf1aef). See its [documented Independent verification section](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/51c58c2865068eb338bac64540608b1b7ccf1aef/docs/verify-live-state.md#independent-verification). This is not an npm bridge or Marketplace Action subcommand. The published SDK/Action summaries do not independently verify a signature. Access to the approved factory checkout is required for this exact existing command.

Obtain a trusted, independently pinned signing public-key JWKS as `pinned-keys.json`. The documented public key endpoint is `GET https://api.creatordeskai.com/verify/keys.json`, but a key fetched only from the same untrusted bundle or copied receipt is not a trusted pin. Establish the correct publisher/key fingerprint through a separately trusted channel and verify it; retain historical trusted keys through rotations according to your own trust policy. No private signing key is needed or requested. If no separately trusted key is available, stop.

From an authorized, reviewed factory checkout of that exact revision with its existing dependencies already installed and supported Node 22/24 environment:

```sh
# Build only in a local checkout with dependencies already available.
npm run build
# Both input files are private local files; command below makes no network request.
node scripts/verify-live-receipt.mjs receipt.json pinned-keys.json
```

Expected success output format: `VALID SIGNATURE <receipt_id> <verdict> <checked_at_utc>`. The signing script checks the trusted Ed25519 key ID, receipt identity/URL/schema, canonical payload digest and signature. Exit 0 means signature integrity under the supplied pinned key; exit 1 means invalid or untrusted input. A valid signature with FAIL/HALT does not pass, and a valid signature with PASS does not automatically establish your task was done. This documentation PR does not build/install factory dependencies, retrieve any owner receipt, fetch any key, or run a live check. It references existing script/function source; the accompanying tests below are independent synthetic fixture checks, not the shipped factory verifier's test suite.

## Verify the scope after the signature

Before any completion decision, review the original owner-approved target and requirements independently. Do not let the AI or a copied summary choose them after the work.

1. Confirm the signed receipt ID is the actual expected receipt and the signed target URL and phase match the previously approved exact canonical target and intended phase.
2. Confirm the checked UTC timestamp falls within the trusted observation window you intended to review. A valid old signature stays valid historically; it does not prove the current state. For a fresh completion gate, reject stale or future-dated evidence and any reused receipt that is not the current attempt.
3. Confirm the expected ordered check types and per-row statuses, and treat unknown, failed, missing or conflicting rows as not done. A signature verifies integrity even if scope, time or result is unsuitable. `canonical_sha256` is the canonical JSON body digest, not the receipt signature or request commitment.
4. The signed v1 payload commits to the normalized server request via `request_sha256`. It does **not** echo each literal expected operand or disclose the server's private scope value. The service computes the digest over canonical `{plan, scope}`. Merely comparing row types or a user-visible copy of expected words cannot independently demonstrate that hidden request commitment matches every approved operand. A full audit would need an authorized, trustworthy committed-plan source or an independent fresh observation. The existing verifier proves signed payload integrity; do not assert independent proof of all exact operands from the JSON alone.
5. Preserve any other unsupported, missing or unverified requirements. Private emails, files, logins and bookings are outside the existing public v1 capability. An AI host must actually enforce a gate; a receipt cannot make it do so. If evidence is insufficient, say Couldn't check.

A new observation is a separate action with normal authorization, quota and possible quote requirements; never auto-pay, add a key, retry or recheck merely to make a receipt shareable.

## Interoperability details

The existing v1 signing implementation removes the outer receipt_sha256 and signature fields, canonicalizes remaining JSON by sorting object keys in JS UTF-16 order and preserving array order, using JSON scalar serialization, then computes lowercase SHA-256 of UTF-8 bytes. Ed25519 signs UTF-8 bytes consisting of `creator-desk/verify-live-state/v1`, a NUL byte, followed by the 64-character digest in ASCII. The key ID is SHA-256 of the public Ed25519 key's SPKI DER bytes. The signature is canonical unpadded base64url. Use an actual trusted public key; never trust a key embedded in a receipt. Reject malformed or ambiguous JSON rather than making an integrity claim from ambiguous input. This is receipt canonicalization, not the RFC 8785 canonical body digest.

## Offline educational tests

```sh
node --test docs/public-receipt-validation-fixtures.test.mjs
```

Tests generate ephemeral synthetic Ed25519 keys, sign a made-up v1 receipt and independently exercise the documented protocol. They show why tampered payloads, wrong/unpinned keys, unsigned summaries and bad signatures cannot be validated, and why a valid but wrong-target, stale, future, FAIL or HALT receipt cannot satisfy a scoped completion decision. These fixtures are not live receipts, not actual owner records, and not a new shipped verification library. They do not independently bind concealed expected values, and their scope check is intentionally illustrative, not a universal gate. No network or credentials required.

Source references: [factory signed receipt implementation](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/51c58c2865068eb338bac64540608b1b7ccf1aef/src/storage/receipts.ts), [existing offline script](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/51c58c2865068eb338bac64540608b1b7ccf1aef/scripts/verify-live-receipt.mjs), [private authorization routes](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/blob/51c58c2865068eb338bac64540608b1b7ccf1aef/src/live-routes.ts), [current consumer checker](https://github.com/creatordeskai-prog/CreatorDeskAI/blob/37f38d3add86ba69824835d5d770fed22ef7c25c/marketing-site/verify/check/check.mjs), [developer quickstart source](https://github.com/creatordeskai-prog/CreatorDeskAI/blob/37f38d3add86ba69824835d5d770fed22ef7c25c/marketing-site/verify-live-state/developers/index.html).

# Make: check a public page before you continue (manual dry run)

This is a **copy-ready setup guide**, not an exported/installed Make blueprint or a production automation. It uses standard built-in modules only; the Make Code module requires a paid plan, so do not add it. The strict companion validator runs locally with Node, offline and without dependencies. No account creation, Make credit or API payment was incurred to prepare or test this guide.

## What you can verify

One public HTTPS page loads with HTTP 200 and contains exact public words in its returned content. The result is PASS, FAIL or HALT_AND_RECHECK. It does not confirm emails, logins, files, bookings, JavaScript-added text or a whole AI task. A receipt reference is returned by the provider; this guide does not independently verify its cryptographic signature. No action is authorized by PASS.

## Build a new *manual-only* test scenario

Do this only in your existing Make workspace and only after checking that all needed modules fit your existing included credits and there is no paid overage. Do not create a new plan, add paid credits, add the Make Code app, or schedule it. Use the public example only. If your host exposes a retry setting you cannot disable, do not run a live scenario; use the offline fixtures below.

### 1. Scenario settings

Keep scheduling off / on-demand manual **Run once** only, no webhook, no loops. Gear settings: **Store incomplete executions** OFF; do not configure Retry, Resume, Skip, automatic completion, or substitute error output. Attach a dedicated **Rollback** error handler to HTTP and Parse JSON nodes (no actions on the error path) to terminate instead of retrying or proceeding. Set timeout below. Important: [Make documents automatic backoff even when incomplete executions are disabled](https://help.make.com/exponential-backoff) for unhandled connection/timeouts. Therefore an inactive manual scenario and explicit stop/rollback handling are essential, but actual host retry behavior must still be verified in a separately approved isolated workspace test with no paid usage before operational use. Do not claim this guide has proven that behavior. Never add actions or activate a schedule just because the test guide exists. A successful Make run icon is not a Verify verdict. Execution logs may retain public test inputs; no private data, tokens or raw AI conversation.

### 2. Capture the original request and start time

Use Tools > Set multiple variables (or equivalent existing built-in variable module), scope this execution only:
- expectedTarget = `https://example.com/`
- expectedWords = `Example Domain`
- startedAt = the `now` date value at the beginning of this manual run, not the response's own timestamp.
Do not map external user/agent/webhook input. Keep the approved target and words fixed in the HTTP request and mapping. If changing a test next time, update both approved constants and request body together, choose only public words, manually review the exact request, start a new run. Never copy a private URL or URL with credentials, query or fragment.

### 3. HTTP v4 > Make a request

| Field | Value |
|---|---|
| Authentication type | No authentication |
| URL | `https://api.creatordeskai.com/v1/verify-live-state` |
| Method | POST |
| Headers | Accept: application/json |
| Query parameters | None |
| Body content type | application/JSON |
| Body input method | JSON string |
| Body | Copy the JSON below exactly for the default |
| Parse response | No — retain raw response text for strict local validation |
| Pagination | Empty |
| Return error if HTTP request fails | Yes |
| Timeout | 12 seconds |
| Allow redirects | No |
| Share cookies / proxy / custom TLS bypass | No |
| Error route | Rollback only; no retry, no resume, no substitution |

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
One anonymous public REST call per manual run, no payment or MCP fallback. Free allowance: 15 anonymous checks per IP per UTC day. 402 means no payment was made: stop. 429 means quota/rate limitation: stop and do not automatically retry. Non-200, connection errors, timeout and redirects never count as evidence.

### 4. Optional no-code candidate filter (no external actions)

Add the filter between HTTP and JSON > Parse JSON. Require **HTTP status code exactly 200** and the actual HTTP response Content-Type beginning with application/json; missing fields mean block. Use only the real status/header mapping from this HTTP node, not fields inside the body. Parse JSON maps the raw Data/body text from that same node; an invalid JSON/parse error must terminate via Rollback. You can build the data structure from the representative synthetic example fixture `fixture-response.json` in this directory; do not make extra live calls just to learn mappings. Use a root JSON **collection** (not array): Make Parse JSON produces multiple bundles for top-level arrays. Never allow a multiply-bundled response to reach any action.

Optional router after Parse JSON: exactly one qualifying route to a **Tools Set variable** value "Candidate for manual review — not verified yet"; the fallback route, if used, to a local variable "STOP — not confirmed," with no onward actions. Or omit fallback and let filter reject the bundle entirely. Never connect either route to sending, publishing, payments, approval or other external actions.

Set **AND** conditions on the candidate route (no OR). All required fields must be present and mapped from the same parsed response; if mapping does not expose a field or Make cannot distinguish absent/null, leave this route disabled and use the strict local validator only.

| Parsed response predicate | Required |
|---|---|
| verdict | exact text PASS |
| target_url | exact expectedTarget from step 2 |
| phase | exact final |
| receipt_id | matches `^vls_[0-9a-f]{32}$` |
| receipt_url | exactly concat `https://creatordeskai.com/verify/` + receipt_id |
| resolved_status | numeric 200 |
| drift_detected | explicitly null, not true/false/unknown |
| length(check_results) | numeric 2 |
| first row | index 0, type url_status, status PASS |
| second row | index 1, type output_contains, status PASS |
| checked_at_utc | canonical ISO UTC with milliseconds; valid timestamp; from run start minus 5 sec through now plus 5 sec; no older than 120 sec |
| startedAt | no older than 120 sec; not future by more than 5 sec |

Make array mapping uses 1-based positions (the row's own index field is 0-based). Example mapping functions using actual mapped token CHECK_RESULTS: `length(CHECK_RESULTS)`; `get(CHECK_RESULTS; 1.index)`; `get(CHECK_RESULTS; 1.type)`; `get(CHECK_RESULTS; 1.status)`; `get(CHECK_RESULTS; 2.index)`; then type/status. UTC parsing `parseDate(CHECKED_AT; "YYYY-MM-DDTHH:mm:ss.SSS[Z]"; "UTC")`, format back and require exact equality to reject rolled dates. Compare date values to `addSeconds(STARTED_AT; -5)`, `addSeconds(now; 5)`, and `addSeconds(now; -120)`. Preserve actual null semantics; do not substitute empty string/false. The parsed filter is only a convenience candidate indicator: Make may coerce types, omit null, collapse duplicate JSON keys, or split arrays, and this guide has not been executed on actual Make. A parsed PASS alone must NEVER trigger anything. The raw validator is the strict decision step.

### 5. Strict local review — never use a Make action as proof

Use the same manually observed **raw** Data/body text, actual HTTP status, actual content-type and captured start UTC from this exact run. Do not paste an AI's claimed result, a parsed/reserialized body, another run, or a third-party response. Run within two minutes. Save the public raw body temporarily as `response.json` on your local machine only; delete after review. No secrets. From checkout:

```sh
node examples/make/validate-public-check.mjs 'https://example.com/' 'Example Domain' 'ACTUAL_RUN_START_UTC' 200 'application/json' < response.json
```

Replace the literal ACTUAL_RUN_START_UTC with the actual recorded UTC start (e.g. 2026-12-25T12:00:00.000Z only for illustration), 200 and media type with the exact HTTP module observations. If you cannot obtain the raw body/status/time, if the execution failed, if the filter was blocked, or if the raw output is inaccessible, stop. Do not fabricate a response to pass. Script validates raw JSON including duplicate names and bounded body, exact target, phase, both ordered checks, receipt shape/time, correct resolved status/aggregate, freshness within this run. Only provider PASS returns exit 0 / allow_human_review:true; FAIL or HALT returns nonzero and no continuation. The provider response does not echo expected words; trust linkage is the direct same-run HTTP request with fixed reviewed literals, not a guarantee that copied bytes are authentic or a separate receipt-signature verification. It never sends a network request or triggers an action. Human review remains necessary for additional work; any new real action requires its own approval and reviewed gate. Do not use unreviewed Make mappings for automated enforcement.

## Offline tests (no Make account required)

Run `node --test examples/make/validate-public-check.test.mjs`. Synthetic fixture times are fixed; never run a historical fixture and claim it is fresh live proof. No dependencies or network. Actual Make workspace import/run/filter/rollback and retry behavior are not tested; this is documentation and offline validation only, not activated. No Make credits or payments were used in authoring/testing.

Official Make sources (consulted Dec 25 2026): [HTTP v4](https://apps.make.com/http), [JSON module](https://apps.make.com/json), [filters](https://help.make.com/filtering), [router/fallback](https://help.make.com/router), [scenario settings](https://help.make.com/scenario-settings), [error handlers](https://help.make.com/Overview-of-error-handling), [backoff](https://help.make.com/exponential-backoff), [array functions](https://help.make.com/array-functions), [general mapping](https://help.make.com/general-functions), [date functions](https://help.make.com/date-and-time-functions), [Make Code requires paid plan](https://help.make.com/the-make-code-app-is-available).

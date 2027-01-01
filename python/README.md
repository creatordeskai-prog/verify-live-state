# Verify Live State Python client

This is a **source candidate** from Creator Desk AI. It is not yet published on PyPI. It is a small, typed Python 3.10+ wrapper for existing public HTTPS/JSON evidence checks. It cannot inspect private accounts or prove an entire AI task. It is not affiliated with or endorsed by LangChain or CrewAI.

From a reviewed repository checkout:

```sh
python -m pip install ./python
```

```python
from verifylivestate import VerifyClient, VerifyError

try:
    receipt = VerifyClient().check_text("https://example.com/", "Example Domain")
    # A receipt is not authorization or a whole-task success.
    print(receipt.verdict, receipt.receipt_id, receipt.checked_at_utc)
    if receipt.verdict != "PASS":
        raise SystemExit(1)
except VerifyError:
    raise SystemExit("No usable receipt. Stop; do not automatically retry.")
```

Check an independently approved JSON release marker instead. This is a template, not a claim that a specific live API version currently passes. Set both environment variables from your trusted release plan or build output before running; do not derive the expected value from the live page being tested.

```python
import os
from verifylivestate import VerifyClient

receipt = VerifyClient().check_json(
    os.environ["APPROVED_PUBLIC_RELEASE_URL"], "/release",
    os.environ["APPROVED_RELEASE_ID"],
)
if receipt.verdict != "PASS":
    raise SystemExit(1)
```

The two methods check HTTP 200 plus exact literal public response text or typed scalar equality at an RFC 6901 JSON Pointer. They intentionally accept only ordinary public HTTPS hostnames/paths without credentials, query, fragments, IP literals or encoded paths. The server enforces public-network restrictions. Each call makes one request to the fixed `https://api.creatordeskai.com/v1/verify-live-state` endpoint, with no automatic retry, fallback, redirect or payment. On HTTP 402, rate limit, transport error or malformed receipt, the client raises `VerifyError` without echoing an error-body or key. Invalid local input raises `ValueError`. Receipts are scoped to the submitted conditions and time; these client-side structure and consistency checks are **not** independent signature verification. See [receipt validation guidance](https://github.com/creatordeskai-prog/verify-live-state/blob/main/docs/public-receipt-validation.md).

## Free and prepaid access

- Default `VerifyClient()` is anonymous (15 checks/IP/UTC day shared with free public MCP). It ignores the environment key.
- For a free developer key (100 checks/UTC day), use [developer setup](https://verifylivestate.com/verify-live-state/developers/).
- Optional one-time $10 for 1,500 prepaid checks: [current offer](https://buy.stripe.com/cNi14m5N16042pWdEi8N20C). The prepaid key is REST-only, not public MCP. Each accepted call may consume one available check, even if the verdict is FAIL or HALT. There is no automatic billing or payment negotiation in this client.
- Store the issued key securely in process environment variable `VLS_API_KEY` and explicitly opt in with `VerifyClient.from_env()`. Never put a key in agent arguments, URL, source, logs or chat. The client places it only in the fixed REST endpoint's HTTPS Authorization bearer header. Do not share owner receipt links or embed keys in tool configurations.

## Optional agent integrations

The host owns the acceptance criteria, call budget and decision to mark work done. These are ordinary local tools, not automatic enforcement or third-party partnerships. Default tools are anonymous even when an environment key is set; the host may separately use the authenticated REST client. Do not configure model loops to retry a check automatically. Disable hosted tracing/telemetry if you need local execution only.

### LangChain

```sh
python -m pip install './python[langchain]'
python python/examples/langchain_check.py
```

```python
from verifylivestate.langchain import make_verify_tool
tools = [make_verify_tool()]  # Add to a host-controlled LangChain agent.
```

### CrewAI

```sh
python -m pip install './python[crewai]'
CREWAI_DISABLE_TELEMETRY=true OTEL_SDK_DISABLED=true python python/examples/crewai_check.py
```

```python
from verifylivestate.crewai import VerifyLiveStateTool
tools = [VerifyLiveStateTool()]  # Add to a host-controlled CrewAI agent.
```

Both examples call the actual tool directly, without an LLM/provider key, and make one explicit anonymous Verify REST check. For JSON, pass `mode="json"`, `pointer="/release"` and the independently expected typed scalar. Configure host workflow to stop on any non-PASS, do not claim other work verified. CrewAI's tool disables caching of these live checks; host-side caches still must be disabled. Production agent/provider behavior is outside these direct-tool smoke tests.

Product: https://verifylivestate.com/  
No-install checker: https://verifylivestate.com/verify/check/  
Developer installation: https://verifylivestate.com/install/

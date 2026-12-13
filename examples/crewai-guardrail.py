"""pip install crewai. Provide an Agent, trusted TARGET_URL and a CI-approved EXPECTED_RELEASE.
The task must output only a public HTTPS /version.json URL with a release field.
"""
import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from crewai import Agent, Task, TaskOutput


class NoRedirects(HTTPRedirectHandler):
    """Never forward the verifier credentials to an unexpected origin."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


verifier = build_opener(NoRedirects())


def verify_live_state_guardrail(result: TaskOutput) -> tuple[bool, str]:
    url = result.raw.strip()
    expected_url = os.getenv("TARGET_URL")
    expected = os.getenv("EXPECTED_RELEASE")  # Independent, trusted CI artifact ID.
    if not expected_url or not expected:
        return False, "Configure TARGET_URL and EXPECTED_RELEASE from trusted CI."
    try:
        parts = urlsplit(url)
        valid = parts.scheme == "https" and parts.hostname and not (
            parts.username or parts.password or parts.query or parts.fragment
        ) and parts.path == "/version.json"
    except ValueError:
        valid = False
    if not valid or url != expected_url:
        return False, "Return only the trusted public HTTPS /version.json URL."
    headers = {"Content-Type": "application/json"}
    if key := os.getenv("VLS_API_KEY"):
        headers["Authorization"] = f"Bearer {key}"
    body = json.dumps({"target_url": url, "phase": "final", "checks": [
        {"type": "json_path_equals", "target": "/release", "expected": expected}
    ]}).encode()
    try:
        request = Request("https://api.creatordeskai.com/v1/verify-live-state", data=body, headers=headers, method="POST")
        with verifier.open(request, timeout=12) as response:
            proof = json.load(response)
    except (HTTPError, URLError, TimeoutError, ValueError):
        return False, "Verification unavailable or quota exhausted. Keep the task open."
    if not isinstance(proof, dict) or proof.get("verdict") != "PASS" or proof.get("target_url") != url or not isinstance(proof.get("receipt_id"), str) or not proof["receipt_id"].strip():
        return False, "Live release check did not pass. Repair the deployment before retrying."
    return True, f"{url} — receipt {proof['receipt_id']}"


def guarded_task(agent: Agent) -> Task:
    return Task(
        description="Return the trusted TARGET_URL for the already-deployed release. Do not deploy or change anything.",
        expected_output="A public HTTPS /version.json URL",
        agent=agent,
        guardrail=verify_live_state_guardrail,
        guardrail_max_retries=3,
    )

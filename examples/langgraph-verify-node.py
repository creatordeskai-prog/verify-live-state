"""pip install langgraph. Set VLS_API_KEY for private receipts and the quota.
Run with TARGET_URL=https://your-public-app.example/version.json EXPECTED_RELEASE=<CI artifact id>.
"""
import json
import os
from typing import Literal, TypedDict
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from langgraph.graph import END, START, StateGraph


class NoRedirects(HTTPRedirectHandler):
    """Never forward the verifier credentials to an unexpected origin."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


verifier = build_opener(NoRedirects())


class State(TypedDict):
    target_url: str
    expected_release: str
    attempts: int
    verdict: str
    receipt_id: str


def repair_agent(state: State) -> dict:
    """Connect a bounded diagnostic or repair step. Never repeat an uncertain write or change expected_release."""
    raise NotImplementedError("Connect your existing repair agent here")


def verify_before_done(state: State) -> dict:
    body = json.dumps({
        "phase": "final",
        "target_url": state["target_url"],
        "checks": [{"type": "json_path_equals", "target": "/release", "expected": state["expected_release"]}],
    }).encode()
    headers = {"Content-Type": "application/json"}
    if key := os.getenv("VLS_API_KEY"):
        headers["Authorization"] = f"Bearer {key}"
    request = Request("https://api.creatordeskai.com/v1/verify-live-state", data=body, headers=headers, method="POST")
    try:
        with verifier.open(request, timeout=12) as response:
            result = json.load(response)
        if not isinstance(result, dict) or result.get("target_url") != state["target_url"]:
            raise ValueError("Unbound verification result")
        verdict = result.get("verdict", "HALT_AND_RECHECK")
        receipt = result.get("receipt_id")
        if verdict not in ("PASS", "FAIL", "HALT_AND_RECHECK") or (
            verdict == "PASS" and (not isinstance(receipt, str) or not receipt.strip())
        ):
            verdict = "HALT_AND_RECHECK"
        return {"verdict": verdict, "receipt_id": receipt if isinstance(receipt, str) else "", "attempts": state["attempts"] + 1}
    except (HTTPError, URLError, TimeoutError, ValueError):
        # Includes 402 and network failure. Never mark a failed observation as PASS.
        return {"verdict": "HALT_AND_RECHECK", "receipt_id": "", "attempts": state["attempts"] + 1}


def next_step(state: State) -> Literal["done", "repair_agent", "blocked"]:
    if state["verdict"] == "PASS":
        return "done"
    return "repair_agent" if state["attempts"] < 3 else "blocked"


def blocked(_: State) -> dict:
    raise RuntimeError("Live verification did not pass after three checks. Do not report completion.")


graph = StateGraph(State)
graph.add_node("verify_before_done", verify_before_done)
graph.add_node("repair_agent", repair_agent)
graph.add_node("blocked", blocked)
graph.add_edge(START, "verify_before_done")
graph.add_conditional_edges("verify_before_done", next_step, {"done": END, "repair_agent": "repair_agent", "blocked": "blocked"})
graph.add_edge("repair_agent", "verify_before_done")
app = graph.compile()

if __name__ == "__main__":
    result = app.invoke({"target_url": os.environ["TARGET_URL"], "expected_release": os.environ["EXPECTED_RELEASE"], "attempts": 0, "verdict": "", "receipt_id": ""})
    print(result["receipt_id"])

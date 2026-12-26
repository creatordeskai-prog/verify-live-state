"""Optional owner-controlled CrewAI guardrail example. No framework import or live API by default.
Existing public release check is unchanged in scope; user approves manifest before work.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import stat
import threading
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener

ENDPOINT = "https://api.creatordeskai.com/v1/verify-live-state"
CAP = 65536
PLAN_CAP = 16384
ID = re.compile(r"[A-Za-z0-9_-]{1,80}")
ARTIFACT = re.compile(r"[A-Za-z0-9._-]{1,128}")


def digest(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def parse_unique(raw: bytes):
    def pairs(items):
        out = {}
        for key, value in items:
            if key in out:
                raise ValueError("duplicate JSON key")
            out[key] = value
        return out

    def reject_constant(_):
        raise ValueError("non-JSON constant")

    return json.loads(raw.decode("utf-8", errors="strict"), object_pairs_hook=pairs,
                      parse_constant=reject_constant)


def timestamp(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z", value):
        raise ValueError("UTC timestamp")
    return datetime.fromisoformat(value[:-1] + "+00:00").timestamp()


def safe_url(value):
    if not isinstance(value, str) or len(value) > 2048 or not value.startswith("https://") or re.search(r"[?#\\\s\x00-\x1f\x7f]", value):
        return False
    try:
        u = urlsplit(value)
        path = unquote(u.path, errors="strict")
        # Deliberately narrow release endpoint. The service still enforces public network restrictions.
        return (u.scheme == "https" and u.netloc == u.hostname and u.port is None
                and "." in u.hostname and not u.hostname.endswith(".")
                and not re.fullmatch(r"(?:\d+\.){3}\d+", u.hostname)
                and not re.search(r"\.(?:local|localhost|internal|test|invalid|example|onion)$", u.hostname)
                and path == "/version.json" and u.path == path)
    except (ValueError, TypeError):
        return False


@dataclass(frozen=True)
class Obligation:
    id: str
    kind: str
    expected: str | None = None


@dataclass(frozen=True)
class ApprovedPlan:
    task_id: str
    target_url: str
    approved_at: float
    expires_at: float
    obligations: tuple[Obligation, ...]
    digest: str


def approved_manifest(raw: bytes, approved_sha: str, now: float) -> ApprovedPlan:
    if not isinstance(raw, bytes) or len(raw) > PLAN_CAP or not isinstance(approved_sha, str) or not re.fullmatch(r"[a-f0-9]{64}", approved_sha) or digest(raw) != approved_sha:
        raise ValueError("manifest digest")
    p = parse_unique(raw)
    if type(p) is not dict or set(p) != {"version", "task_id", "target_url", "approved_at", "expires_at", "obligations"} or type(p["version"]) is not int or p["version"] != 1 or not isinstance(p["task_id"], str) or not ID.fullmatch(p["task_id"]) or not safe_url(p["target_url"]):
        raise ValueError("manifest")
    a, e = timestamp(p["approved_at"]), timestamp(p["expires_at"])
    if not a <= now < e or e <= a or e - a > 86400:
        raise ValueError("approval expired or invalid")
    rows = p["obligations"]
    if type(rows) is not list or not 1 <= len(rows) <= 4:
        raise ValueError("obligations")
    result, ids, public = [], set(), 0
    for row in rows:
        if type(row) is not dict or not isinstance(row.get("id"), str) or not ID.fullmatch(row["id"]) or row["id"] in ids:
            raise ValueError("obligation id")
        ids.add(row["id"])
        if row.get("kind") == "unsupported" and set(row) == {"id", "kind"}:
            result.append(Obligation(row["id"], "unsupported"))
        elif row.get("kind") == "public_json_release" and set(row) == {"id", "kind", "expected"} and isinstance(row["expected"], str) and ARTIFACT.fullmatch(row["expected"]) and public == 0:
            public += 1
            result.append(Obligation(row["id"], "public_json_release", row["expected"]))
        else:
            raise ValueError("unsupported plan shape")
    return ApprovedPlan(p["task_id"], p["target_url"], a, e, tuple(result), approved_sha)


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@dataclass(frozen=True)
class Response:
    status: int
    url: str
    media: str
    body: bytes


def public_transport(body: bytes) -> Response:
    """One explicit free TLS request; no credentials or retry. Caller requires outer process timeout."""
    request = Request(ENDPOINT, data=body, headers={"Accept": "application/json", "Content-Type": "application/json"}, method="POST")
    verifier = build_opener(NoRedirects())
    try:
        with verifier.open(request, timeout=12) as r:
            length = r.headers.get("content-length")
            if length is not None and (not length.isdecimal() or int(length) > CAP):
                return Response(0, ENDPOINT, "", b"")
            return Response(r.status, r.geturl(), r.headers.get("content-type", ""), r.read(CAP + 1))
    except HTTPError as e:
        try:
            return Response(e.code, e.geturl(), "", b"")
        finally:
            e.close()


def halt(reason: str):
    return {"verdict": "HALT_AND_RECHECK", "reason": reason, "receipt_id": "",
            "checked_at_utc": "", "done": False, "scope_verified": False}


def validate(response: Response, plan: ApprovedPlan, started: float, ended: float):
    if response.url != ENDPOINT:
        return halt("WRONG_VERIFIER_ORIGIN")
    if response.status == 402:
        return halt("PAYMENT_REQUIRED_NO_PAYMENT")
    if response.status == 429:
        return halt("RATE_LIMIT_NO_RETRY")
    if response.status != 200 or not isinstance(response.media, str) or not re.fullmatch(r"application/json(?:\s*;.*)?", response.media, re.I) or not isinstance(response.body, bytes) or len(response.body) > CAP:
        return halt("UNAVAILABLE_RESPONSE")
    try:
        p = parse_unique(response.body)
        if type(p) is not dict:
            return halt("INVALID_EVIDENCE")
        rows, code, when, v = p.get("check_results"), p.get("resolved_status"), timestamp(p.get("checked_at_utc")), p.get("verdict")
        rid = p.get("receipt_id")
        if (p.get("target_url") != plan.target_url or p.get("phase") != "final" or not isinstance(rid, str) or not re.fullmatch(r"vls_[0-9a-f]{32}", rid)
            or p.get("receipt_url") != "https://creatordeskai.com/verify/" + rid or when < started or when > ended + 5 or ended < started or ended - when > 120 or ended - started > 120
            or "drift_detected" not in p or p["drift_detected"] is not None or (code is not None and (type(code) is not int or not 100 <= code <= 599))
            or type(rows) is not list or len(rows) != 2 or any(type(r) is not dict or type(r.get("index")) is not int or r["index"] != i or r.get("type") != t or r.get("status") not in ("PASS", "FAIL", "UNOBSERVED") for i, (r, t) in enumerate(zip(rows, ("url_status", "json_path_equals"))))):
            return halt("INVALID_EVIDENCE")
        statuses = [r["status"] for r in rows]
        agg = "HALT_AND_RECHECK" if "UNOBSERVED" in statuses else "FAIL" if "FAIL" in statuses else "PASS"
        if (v != agg or (statuses[0] == "PASS" and code != 200)
            or (statuses[0] == "FAIL" and code in (None, 200)) or (statuses[0] != "PASS" and statuses[1] != "UNOBSERVED")):
            return halt("CONFLICTING_EVIDENCE")
        return {"verdict": v, "reason": {"PASS":"PUBLIC_MATCH","FAIL":"PUBLIC_MISMATCH","HALT_AND_RECHECK":"INCOMPLETE_EVIDENCE"}[v],
                "receipt_id": rid, "checked_at_utc": p["checked_at_utc"], "done": False, "scope_verified": False}
    except (ValueError, TypeError, RecursionError):
        return halt("INVALID_EVIDENCE")


def claim_in(directory: Path, sha: str) -> bool:
    """Local atomic attempt marker, not a global or tamper-proof ledger."""
    if not directory.is_absolute() or directory.resolve(strict=True) != directory or not directory.is_dir() or not re.fullmatch(r"[a-f0-9]{64}", sha):
        raise ValueError("owner state directory")
    try:
        fd = os.open(directory / (sha + ".used"), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        return False
    try:
        os.fsync(fd)
    finally:
        os.close(fd)
    return True



class Gate:
    """Owner-controlled one-shot guardrail; candidate output cannot change the plan."""
    def __init__(self, plan: ApprovedPlan, *, transport=public_transport, claim, clock=time.time, live_free=False):
        self.plan = plan
        self.transport = transport
        self.claim = claim
        self.clock = clock
        self.live_free = live_free is True
        self._used = False
        self._release_used = False
        self._result = halt("NO_EVIDENCE")
        self._lock = threading.Lock()

    def evaluate(self, task_output):
        with self._lock:
            self._result = halt("ATTEMPT_ALREADY_USED")
            if self._used:
                return self._feedback()
            self._used = True
            try:
                if not self.live_free:
                    self._result = halt("FREE_OPT_IN_REQUIRED")
                elif any(x.kind == "unsupported" for x in self.plan.obligations):
                    self._result = halt("UNSUPPORTED_OBLIGATION")
                elif not self.plan.approved_at <= self.clock() < self.plan.expires_at:
                    self._result = halt("APPROVAL_EXPIRED")
                elif not self.claim(self.plan.digest):
                    self._result = halt("ATTEMPT_ALREADY_USED")
                else:
                    # Model output is merely a candidate exact URL, never the source of criteria.
                    raw = getattr(task_output, "raw", None)
                    if type(raw) is not str or raw != self.plan.target_url:
                        self._result = halt("CANDIDATE_SCOPE_MISMATCH")
                    else:
                        started = self.clock()
                        if not self.plan.approved_at <= started < self.plan.expires_at:
                            self._result = halt("APPROVAL_EXPIRED")
                        else:
                            expected = self.plan.obligations[0].expected
                            body = json.dumps({"phase":"final","target_url":self.plan.target_url,"checks":[{"type":"url_status","expected":200},{"type":"json_path_equals","target":"/release","expected":expected}]}, separators=(",", ":")).encode()
                            r = self.transport(body)
                            ended = self.clock()
                            if ended >= self.plan.expires_at:
                                self._result = halt("APPROVAL_EXPIRED")
                            elif ended - started > 20:
                                self._result = halt("TIMEOUT")
                            else:
                                self._result = validate(r, self.plan, started, ended)
            except Exception:
                self._result = halt("UNAVAILABLE")
            return self._feedback()

    def _feedback(self):
        if self._result["verdict"] == "PASS":
            # Preserve original TaskOutput shape: only the approved URL.
            return True, self.plan.target_url
        return False, "Public verification not confirmed (" + self._result["reason"] + "). Stop. No repair, retry or payment."

    def release_result(self, *, crew_completed, final_output):
        """Independent host calls once after the guarded task completed, outside agent control."""
        with self._lock:
            if self._release_used:
                return halt("RELEASE_ALREADY_REVIEWED")
            self._release_used = True
            try:
                if crew_completed is not True:
                    return halt("TASK_NOT_COMPLETED")
                if self._result["verdict"] != "PASS":
                    return dict(self._result)
                if type(getattr(final_output, "raw", None)) is not str or final_output.raw != self.plan.target_url:
                    return halt("FINAL_OUTPUT_SCOPE_MISMATCH")
                now = self.clock()
                when = timestamp(self._result["checked_at_utc"])
                if not self.plan.approved_at <= now < self.plan.expires_at or now < when or now - when > 120:
                    return halt("EVIDENCE_STALE")
                return {**self._result, "done":True, "scope_verified":True}
            except Exception:
                return halt("UNAVAILABLE")


def guardrail_callback(gate: Gate):
    # Current CrewAI validates callable signature; exactly one unannotated parameter.
    def verify_live_state_guardrail(result):
        return gate.evaluate(result)
    return verify_live_state_guardrail


def guarded_task(agent, gate: Gate):
    # Require process-local disabled telemetry before importing CrewAI. No global env mutation.
    if os.getenv("CREWAI_DISABLE_TELEMETRY", "").lower() not in ("true","1","yes","on") or os.getenv("OTEL_SDK_DISABLED","").lower() != "true":
        raise ValueError("local example requires telemetry disabled before importing CrewAI")
    from crewai import Task
    return Task(
        description="Return exactly the owner-approved public release URL " + gate.plan.target_url + ". Do not deploy, repair, modify, send, or spend.",
        expected_output="Only the exact approved public HTTPS /version.json URL",
        agent=agent,
        guardrail=guardrail_callback(gate),
        guardrail_max_retries=0,
    )


def read_manifest(path: Path) -> bytes:
    if not path.is_absolute() or path.resolve(strict=True) != path:
        raise ValueError("absolute owner file required")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode) or st.st_size > PLAN_CAP:
            raise ValueError("manifest size")
        with os.fdopen(fd, "rb", closefd=False) as f:
            return f.read(PLAN_CAP + 1)
    finally:
        os.close(fd)

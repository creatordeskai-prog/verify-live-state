"""One request per call to the existing Verify Live State public REST endpoint."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import ipaddress
import json
import math
import os
import re
from typing import Literal, cast
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

_ENDPOINT = "https://api.creatordeskai.com/v1/verify-live-state"
_CAP = 65536
Verdict = Literal["PASS", "FAIL", "HALT_AND_RECHECK"]
Scalar = str | int | float | bool


class VerifyError(RuntimeError):
    """No usable receipt. Do not mark the task done or automatically retry."""


class _NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@dataclass(frozen=True)
class CheckResult:
    index: int
    type: str
    status: Literal["PASS", "FAIL", "UNOBSERVED"]
    reason: str


@dataclass(frozen=True)
class Receipt:
    receipt_id: str
    verdict: Verdict
    reason: str
    phase: str
    target_url: str
    resolved_status: int | None
    canonical_sha256: str | None
    drift_detected: bool | None
    checked_at_utc: str
    receipt_url: str
    check_results: tuple[CheckResult, ...]

    def to_dict(self) -> dict:
        """Receipt summary from the API, not an independent signature validation."""
        result = asdict(self)
        result["check_results"] = list(result["check_results"])
        return result


def _url(value: str) -> str:
    # Keep first release narrow: ordinary public ASCII hostnames, no credentials,
    # IP literals, query, fragment, nonstandard port or ambiguous path encoding.
    if not isinstance(value, str) or not 1 <= len(value) <= 2048 or not value.startswith("https://") or re.search(r"[?#\\\s\x00-\x1f\x7f]", value):
        raise ValueError("Use a public HTTPS URL without credentials, query or fragment.")
    try:
        u = urlsplit(value)
        h = u.hostname
        if not h or u.netloc != h or not re.fullmatch(r"[a-z0-9.-]+", h) or "." not in h or h.endswith(".") or any(not x or x.startswith("-") or x.endswith("-") for x in h.split(".")) or h.endswith((".local", ".localhost", ".internal", ".test", ".invalid", ".onion", ".example")) or u.path and (not u.path.isascii() or any(x in u.path.split("/") for x in (".", "..")) or "%" in u.path):
            raise ValueError
        try:
            ipaddress.ip_address(h)
        except ValueError:
            if re.fullmatch(r"[0-9.]+", h):
                raise ValueError
        else:
            raise ValueError
        return urlunsplit(("https", h, u.path or "/", "", ""))
    except (ValueError, TypeError):
        raise ValueError("Use an ordinary public HTTPS hostname and path.") from None


def _pairs(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError("duplicate JSON key")
        out[key] = value
    return out


def _constant(_):
    raise ValueError("non-JSON constant")


def _timestamp(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z", value):
        raise ValueError
    return datetime.fromisoformat(value[:-1] + "+00:00")


def _parse(raw: bytes, target: str, types: tuple[str, ...], started: datetime) -> Receipt:
    try:
        d = json.loads(raw, object_pairs_hook=_pairs, parse_constant=_constant)
        if type(d) is not dict or d["target_url"] != target or d["phase"] != "final":
            raise ValueError
        rid = d["receipt_id"]
        if not isinstance(rid, str) or not re.fullmatch(r"vls_[0-9a-f]{32}", rid) or d["receipt_url"] != "https://creatordeskai.com/verify/" + rid:
            raise ValueError
        when = _timestamp(d["checked_at_utc"])
        now = datetime.now(timezone.utc)
        if (when - started).total_seconds() < -5 or (when - now).total_seconds() > 5 or (now - when).total_seconds() > 120:
            raise ValueError
        status = d["resolved_status"]
        digest = d["canonical_sha256"]
        if status is not None and (type(status) is not int or not 100 <= status <= 599):
            raise ValueError
        if digest is not None and (not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest)):
            raise ValueError
        if d["drift_detected"] is not None or not isinstance(d["reason"], str) or not d["reason"] or d["reason"].startswith("Historical signature verified."):
            raise ValueError
        rows = d["check_results"]
        if type(rows) is not list or len(rows) != len(types):
            raise ValueError
        checks = []
        for i, (r, t) in enumerate(zip(rows, types)):
            if type(r) is not dict or type(r["index"]) is not int or r["index"] != i or r["type"] != t or r["status"] not in ("PASS", "FAIL", "UNOBSERVED") or not isinstance(r["reason"], str):
                raise ValueError
            checks.append(CheckResult(i, t, r["status"], r["reason"]))
        states = [r.status for r in checks]
        verdict = "HALT_AND_RECHECK" if "UNOBSERVED" in states else "FAIL" if "FAIL" in states else "PASS"
        if d["verdict"] != verdict or (checks[0].status == "PASS" and status != 200) or (checks[0].status == "FAIL" and status in (None, 200)):
            raise ValueError
        return Receipt(rid, cast(Verdict, verdict), d["reason"], "final", target, status,
                       digest, None, d["checked_at_utc"], d["receipt_url"], tuple(checks))
    except (ValueError, TypeError, KeyError, RecursionError, OverflowError):
        raise VerifyError("Invalid or inconsistent receipt; evidence unconfirmed.") from None


class VerifyClient:
    """Explicit calls only. Default is anonymous, even if VLS_API_KEY is set."""

    def __init__(self, *, timeout: float = 15):
        if isinstance(timeout, bool) or not isinstance(timeout, (float, int)) or not math.isfinite(timeout) or not 0 < timeout <= 30:
            raise ValueError("Timeout must be in (0, 30] seconds.")
        self._api_key: str | None = None
        self._timeout = timeout

    @classmethod
    def from_env(cls, *, timeout: float = 15) -> VerifyClient:
        """Explicitly opt in to the configured developer or prepaid REST key."""
        key = os.environ.get("VLS_API_KEY")
        if not key:
            raise ValueError("VLS_API_KEY is not configured.")
        if not re.fullmatch(r"[!-~]{1,512}", key):
            raise ValueError("Invalid API key configuration.")
        client = cls(timeout=timeout)
        client._api_key = key
        return client

    def check_text(self, target_url: str, expected: str) -> Receipt:
        """HTTP 200 and literal response text. Never submit private information."""
        if not isinstance(expected, str) or not expected.strip() or len(expected) > 512:
            raise ValueError("Expected public text must be 1–512 characters.")
        return self._check(target_url, {"type": "output_contains", "expected": expected})

    def check_json(self, target_url: str, pointer: str, expected: Scalar) -> Receipt:
        """HTTP 200 and typed scalar equality at a JSON Pointer."""
        if not isinstance(pointer, str) or len(pointer) > 512 or (pointer and not pointer.startswith("/")) or re.search(r"~(?![01])", pointer):
            raise ValueError("Use an RFC 6901 JSON Pointer (e.g. /release).")
        if type(expected) not in (str, int, float, bool) or (isinstance(expected, str) and len(expected) > 512) or (type(expected) is float and not math.isfinite(expected)) or (type(expected) in (int, float) and abs(expected) > 9007199254740991):
            raise ValueError("Use a bounded JSON string, Boolean or interoperable finite number.")
        return self._check(target_url, {"type": "json_path_equals", "target": pointer, "expected": expected})

    def _check(self, target_url: str, rule: dict) -> Receipt:
        target = _url(target_url)
        data = json.dumps({"target_url": target, "phase": "final",
                           "checks": [{"type": "url_status", "expected": 200}, rule]},
                          allow_nan=False, separators=(",", ":")).encode()
        headers = {"Content-Type": "application/json", "Accept": "application/json", "Cache-Control": "no-cache"}
        if self._api_key is not None:
            headers["Authorization"] = "Bearer " + self._api_key
        req = Request(_ENDPOINT, data=data, headers=headers, method="POST")
        started = datetime.now(timezone.utc)
        try:
            with build_opener(_NoRedirects()).open(req, timeout=self._timeout) as response:
                if response.status != 200 or response.geturl() != _ENDPOINT or response.headers.get_content_type() != "application/json" or response.headers.get("Content-Range") is not None:
                    raise VerifyError("Unexpected verifier response; evidence unconfirmed.")
                raw = response.read(_CAP + 1)
                if len(raw) > _CAP:
                    raise VerifyError("Oversized response; evidence unconfirmed.")
        except HTTPError as exc:
            code = exc.code
            exc.close()
            messages = {401: "Key rejected", 402: "Payment required or prepaid credits unavailable", 403: "Request forbidden", 429: "Rate limit reached"}
            raise VerifyError(messages.get(code, f"Verifier HTTP {code}") + "; no payment or retry.") from None
        except (OSError, URLError, TimeoutError):
            raise VerifyError("Verifier unavailable; no retry.") from None
        return _parse(raw, target, ("url_status", rule["type"]), started)

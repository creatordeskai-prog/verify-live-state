"""Copy-only GitLab CI public evidence gate; anonymous, no deployment or payment."""
import datetime as dt
import http.client
import json
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

ENDPOINT = "https://api.creatordeskai.com/v1/verify-live-state"
MAX_BODY = 65536
UNKNOWN = "Couldn't check: evidence unavailable or incomplete. No payment attempted."
FAIL = "Not found: a required public check failed."
PASS = "Confirmed: the selected public HTTP status and literal text both passed."
FIELDS = {"receipt_id", "verdict", "reason", "phase", "target_url", "resolved_status",
          "canonical_sha256", "drift_detected", "checked_at_utc", "receipt_url", "check_results"}
ROW_FIELDS = {"index", "type", "status", "reason"}

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate key")
        result[key] = value
    return result

def invalid_constant(_):
    raise ValueError("non-JSON number")

def parse(raw):
    return json.loads(raw.decode("utf-8", errors="strict"), object_pairs_hook=unique,
                      parse_constant=invalid_constant)

def now():
    return dt.datetime.now(dt.timezone.utc)

def config_ok(c):
    if type(c) is not dict or set(c) != {"target_url", "expected_text"}:
        return False
    target, expected = c["target_url"], c["expected_text"]
    if not isinstance(target, str) or not isinstance(expected, str):
        return False
    # Narrow, reviewed, canonical public DNS URL only; no query, encoded data,
    # userinfo, IP, port, backslash, or path traversal. Service still enforces SSRF.
    if len(target) > 2048 or not re.fullmatch(r"https://[a-z0-9.-]+/[A-Za-z0-9._~/\-]*", target):
        return False
    u = urllib.parse.urlsplit(target)
    if (not u.hostname or "." not in u.hostname or u.netloc != u.hostname
        or re.fullmatch(r"[0-9.]+", u.hostname) or ".." in u.hostname
        or u.hostname.endswith((".localhost", ".local", ".internal", ".test", ".invalid", ".example"))
        or any(piece in (".", "..") for piece in u.path.split("/"))):
        return False
    if not 1 <= len(expected.encode("utf-8")) <= 256 or expected != expected.strip():
        return False
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in expected):
        return False
    # Defensive screen, not a complete privacy detector. Owner reviews exact public data.
    if re.search(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:bearer|password|api[_ -]?key|token|secret)\b|(?:sk_(?:live|test)_|gh[pousr]_)[\w-]+|vls_[A-Za-z0-9_-]{43}", expected, re.I):
        return False
    return True

def reason_ok(v):
    return isinstance(v, str) and 1 <= len(v) <= 400 and bool(v.strip())

def run(config, opener=None, clock=now):
    try:
        if not config_ok(config):
            return 1, UNKNOWN
        checks = [{"type": "url_status", "expected": 200},
                  {"type": "output_contains", "expected": config["expected_text"]}]
        body = json.dumps({"target_url": config["target_url"], "phase": "final",
                           "checks": checks}).encode("utf-8")
        request = urllib.request.Request(ENDPOINT, data=body, method="POST",
                    headers={"Content-Type": "application/json", "Accept": "application/json",
                             "Cache-Control": "no-store"})
        # Never read VLS_API_KEY, CI_JOB_TOKEN, or any payment credentials.
        # Ignore environment proxy settings; fixed HTTPS target and no redirect.
        if opener is None:
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        started = clock()
        with opener.open(request, timeout=12) as response:
            if (response.status != 200 or response.geturl() != ENDPOINT
                or response.headers.get("Content-Range") is not None
                or response.headers.get_content_type() != "application/json"):
                return 1, UNKNOWN
            raw = response.read(MAX_BODY + 1)
        ended = clock()
        if len(raw) > MAX_BODY:
            return 1, UNKNOWN
        proof = parse(raw)
        if type(proof) is not dict or set(proof) != FIELDS:
            return 1, UNKNOWN
        receipt, rows, code, digest = (proof["receipt_id"], proof["check_results"],
                                        proof["resolved_status"], proof["canonical_sha256"])
        if (proof["target_url"] != config["target_url"] or proof["phase"] != "final"
            or not isinstance(receipt, str) or not re.fullmatch(r"vls_[0-9a-f]{32}", receipt)
            or proof["receipt_url"] != "https://creatordeskai.com/verify/" + receipt
            or not reason_ok(proof["reason"]) or proof["reason"].startswith("Historical signature verified.")
            or proof["drift_detected"] is not None
            or not (digest is None or isinstance(digest, str) and re.fullmatch(r"[0-9a-f]{64}", digest))
            or not (code is None or type(code) is int and 100 <= code <= 599)
            or type(rows) is not list or len(rows) != 2):
            return 1, UNKNOWN
        stamp = proof["checked_at_utc"]
        if not isinstance(stamp, str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z", stamp):
            return 1, UNKNOWN
        observed = dt.datetime.fromisoformat(stamp.replace("Z", "+00:00"))
        if not (dt.timedelta(0) <= ended - started <= dt.timedelta(seconds=30)
                and started - dt.timedelta(seconds=2) <= observed <= ended + dt.timedelta(seconds=2)):
            return 1, UNKNOWN
        statuses = []
        for i, row in enumerate(rows):
            if (type(row) is not dict or set(row) != ROW_FIELDS
                or type(row["index"]) is not int or row["index"] != i
                or row["type"] != checks[i]["type"]
                or row["status"] not in ("PASS", "FAIL", "UNOBSERVED")
                or not reason_ok(row["reason"])):
                return 1, UNKNOWN
            statuses.append(row["status"])
        verdict = ("HALT_AND_RECHECK" if "UNOBSERVED" in statuses else
                   "FAIL" if "FAIL" in statuses else "PASS")
        if (proof["verdict"] != verdict or
            statuses[0] == "PASS" and code != 200 or
            statuses[0] == "FAIL" and (code is None or code == 200)):
            return 1, UNKNOWN
        if verdict == "PASS" and statuses == ["PASS", "PASS"] and code == 200:
            return 0, PASS
        if verdict == "FAIL":
            return 1, FAIL
    except (OSError, ValueError, KeyError, TypeError, AttributeError, OverflowError,
            RecursionError, http.client.HTTPException):
        pass
    return 1, UNKNOWN

if __name__ == "__main__":
    try:
        config = parse(pathlib.Path(__file__).with_name("approved-public-check.json").read_bytes())
        exit_code, message = run(config)
    except (OSError, ValueError, TypeError, RecursionError):
        exit_code, message = 1, UNKNOWN
    # Bounded generic message: never echo config, raw response, receipt ID, or credentials.
    print(message, file=sys.stdout if exit_code == 0 else sys.stderr)
    sys.exit(exit_code)

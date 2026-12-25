"""Offline tests execute the actual embedded workflow Python, not a copy."""
from pathlib import Path
import copy
import datetime as dt
from email.message import Message
import json
import unittest
import urllib.error

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / "examples" / "verify-public-text.yml"
SOURCE = WORKFLOW.read_text()
PYTHON = SOURCE.split("          python3 - <<'PY'\n", 1)[1].split("          PY\n", 1)[0]
NS = {"__name__": "gate_under_test"}
exec(compile("\n".join(line[10:] for line in PYTHON.splitlines()), str(WORKFLOW), "exec"), NS)
RUN = NS["run"]
ENDPOINT = NS["ENDPOINT"]
TIME = dt.datetime(2026, 12, 25, 12, 0, 0, tzinfo=dt.timezone.utc)
ENV = {"VLS_TARGET": "https://example.com/", "VLS_EXPECTED": "Example Domain"}
ID = "vls_" + "a" * 32

def make_proof():
    return {"target_url": ENV["VLS_TARGET"], "phase": "final",
            "resolved_status": 200, "receipt_id": ID,
            "receipt_url": "https://creatordeskai.com/verify/" + ID,
            "checked_at_utc": "2026-12-25T12:00:00.000Z",
            "drift_detected": None, "verdict": "PASS", "reason": "Observed",
            "check_results": [
                {"index": 0, "type": "url_status", "status": "PASS", "reason": "Observed"},
                {"index": 1, "type": "output_contains", "status": "PASS", "reason": "Observed"}]}

class Response:
    def __init__(self, raw, status=200, url=ENDPOINT, mime="application/json", partial=False):
        self.raw, self.status, self.url = raw, status, url
        self.headers = Message()
        self.headers["Content-Type"] = mime
        if partial:
            self.headers["Content-Range"] = "bytes 0-1/3"

    def geturl(self):
        return self.url

    def read(self, n):
        return self.raw[:n]

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

class FakeOpener:
    def __init__(self, response):
        self.response = response
        self.requests = []

    def open(self, request, timeout):
        self.requests.append((request, timeout))
        if isinstance(self.response, Exception):
            raise self.response
        return self.response

def fixture(proof=None, **opts):
    return FakeOpener(Response(json.dumps(make_proof() if proof is None else proof).encode(), **opts))

class GateTests(unittest.TestCase):
    def run_fixture(self, op, env=ENV, clock=lambda: TIME):
        return RUN(env, opener=op, clock=clock)

    def test_valid_exact_text_and_status_pass_once_no_secret(self):
        op = fixture()
        self.assertEqual(self.run_fixture(op, {**ENV, "VLS_API_KEY": "fake-unused"}), (
            0, "Confirmed: public HTTP status and expected text both passed."))
        self.assertEqual(len(op.requests), 1)
        req, timeout = op.requests[0]
        self.assertEqual((req.full_url, req.get_method(), timeout), (ENDPOINT, "POST", 12))
        self.assertEqual(json.loads(req.data), {
            "target_url": ENV["VLS_TARGET"], "phase": "final",
            "checks": [{"type": "url_status", "expected": 200},
                       {"type": "output_contains", "expected": ENV["VLS_EXPECTED"]}]})
        self.assertEqual({k.lower() for k, _ in req.header_items()},
                         {"content-type", "accept", "cache-control"})

    def test_literal_is_not_shell_or_json_interpolation(self):
        expected = 'Price: "$19", literal $(echo no)'
        op = fixture()
        self.assertEqual(self.run_fixture(op, {**ENV, "VLS_EXPECTED": expected})[0], 0)
        self.assertEqual(json.loads(op.requests[0][0].data)["checks"][1]["expected"], expected)

    def test_same_http_200_missing_text_stops(self):
        p = make_proof()
        p["verdict"] = "FAIL"
        p["check_results"][1]["status"] = "FAIL"
        code, message = self.run_fixture(fixture(p))
        self.assertEqual(code, 1)
        self.assertIn("Not found", message)

    def test_status_mismatch_stops(self):
        p = make_proof()
        p["verdict"] = "FAIL"
        p["resolved_status"] = 503
        p["check_results"][0]["status"] = "FAIL"
        self.assertEqual(self.run_fixture(fixture(p))[0], 1)

    def test_halt_stops(self):
        p = make_proof()
        p["verdict"] = "HALT_AND_RECHECK"
        p["check_results"][1]["status"] = "UNOBSERVED"
        self.assertIn("Couldn't check", self.run_fixture(fixture(p))[1])

    def test_bad_verdict_consistency_stops(self):
        p = make_proof()
        p["check_results"][1]["status"] = "FAIL"
        self.assertIn("Couldn't check", self.run_fixture(fixture(p))[1])

    def test_identity_and_receipt_required(self):
        for field, value in [("target_url", "https://example.org/"), ("phase", "baseline"),
                             ("receipt_id", "bogus"), ("receipt_url", "https://example.com/"),
                             ("reason", ""), ("reason", "Historical signature verified."),
                             ("drift_detected", False), ("resolved_status", "200"), ("resolved_status", 500)]:
            with self.subTest(field=field, value=value):
                p = make_proof()
                p[field] = value
                self.assertEqual(self.run_fixture(fixture(p))[0], 1)

    def test_check_rows_exact_order_count_and_type(self):
        for kind in ("missing", "extra", "reverse", "duplicate", "bool index", "wrong type", "no reason"):
            with self.subTest(kind=kind):
                p = make_proof()
                rows = p["check_results"]
                if kind == "missing": rows.pop()
                elif kind == "extra": rows.append(copy.copy(rows[0]))
                elif kind == "reverse": rows.reverse()
                elif kind == "duplicate": rows[1] = copy.copy(rows[0])
                elif kind == "bool index": rows[0]["index"] = False
                elif kind == "wrong type": rows[1]["type"] = "json_path_equals"
                elif kind == "no reason": rows[1].pop("reason")
                self.assertEqual(self.run_fixture(fixture(p))[0], 1)

    def test_bad_timestamp_stops(self):
        for stamp in ("2026-12-24T12:00:00.000Z", "2026-12-25T12:01:00.000Z",
                      "2026-12-25T12:00:00", None):
            p = make_proof()
            p["checked_at_utc"] = stamp
            self.assertEqual(self.run_fixture(fixture(p))[0], 1)

    def test_too_long_run_stops(self):
        times = iter([TIME, TIME + dt.timedelta(seconds=31)])
        self.assertEqual(self.run_fixture(fixture(), clock=lambda: next(times))[0], 1)

    def test_non_200_stops_no_retry_or_payment(self):
        for status in (201, 301, 402, 403, 429, 500):
            op = fixture(status=status)
            self.assertEqual(self.run_fixture(op)[0], 1)
            self.assertEqual(len(op.requests), 1)

    def test_network_errors_stop_no_retry(self):
        for err in (TimeoutError(), urllib.error.URLError("offline"),
                    urllib.error.HTTPError(ENDPOINT, 402, "quote", {}, None)):
            op = FakeOpener(err)
            self.assertEqual(self.run_fixture(op)[0], 1)
            self.assertEqual(len(op.requests), 1)

    def test_actual_response_target_type_and_partial(self):
        for opts in ({"url": "https://example.com/"}, {"mime": "text/html"}, {"partial": True}):
            self.assertEqual(self.run_fixture(fixture(**opts))[0], 1)

    def test_malformed_duplicate_large_invalid_utf8_json_stop(self):
        for raw in (b"{}", b"null", b"[]", b"not json", b"\xff",
                    b'{"verdict":"FAIL","verdict":"PASS"}', b'{"n":NaN}', b"x" * 65537):
            op = FakeOpener(Response(raw))
            self.assertEqual(self.run_fixture(op)[0], 1)

    def test_missing_or_private_style_input_no_request(self):
        for target in ("", "http://example.com/", "https://example.com/?token=x",
                       "https://example.com/#x", "https://user:password@example.com/",
                       "https://localhost/", "https://example.com:8443/"):
            op = fixture()
            self.assertEqual(self.run_fixture(op, {**ENV, "VLS_TARGET": target})[0], 1)
            self.assertEqual(op.requests, [])
        for expected in ("", " ", "x\nx", " " + ENV["VLS_EXPECTED"], "x" * 257):
            op = fixture()
            self.assertEqual(self.run_fixture(op, {**ENV, "VLS_EXPECTED": expected})[0], 1)
            self.assertEqual(op.requests, [])

    def test_copy_only_no_privileged_context(self):
        prefix = SOURCE.split("          python3 - <<'PY'")[0]
        self.assertIn("workflow_call:", prefix)
        self.assertIn("workflow_dispatch:", prefix)
        self.assertIn("permissions: {}", prefix)
        self.assertNotIn("pull_request_target", prefix)
        self.assertNotIn("secrets.", prefix)
        self.assertNotIn("uses:", prefix)
        self.assertNotIn("continue-on-error", prefix)
        self.assertIn("NoRedirect", PYTHON)

if __name__ == "__main__":
    unittest.main()

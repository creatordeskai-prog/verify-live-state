import copy
from datetime import datetime, timezone
from email.message import Message
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError
from verifylivestate import VerifyClient, VerifyError

ENDPOINT = "https://api.creatordeskai.com/v1/verify-live-state"
TARGET = "https://example.com/"
RID = "vls_" + "a" * 32


def proof(kind="output_contains"):
    return {"receipt_id": RID, "verdict": "PASS", "reason": "All conditions satisfied.",
            "phase": "final", "target_url": TARGET, "resolved_status": 200,
            "canonical_sha256": None, "drift_detected": None,
            "checked_at_utc": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            "receipt_url": "https://creatordeskai.com/verify/" + RID,
            "check_results": [{"index": 0, "type": "url_status", "status": "PASS", "reason": "Condition satisfied."},
                              {"index": 1, "type": kind, "status": "PASS", "reason": "Condition satisfied."}]}


class Response:
    def __init__(self, data, *, status=200, url=ENDPOINT, mime="application/json"):
        self.status, self.url = status, url
        self.headers = Message()
        self.headers["Content-Type"] = mime
        self.data = data if isinstance(data, bytes) else json.dumps(data).encode()

    def geturl(self):
        return self.url

    def read(self, maxbytes):
        return self.data[:maxbytes]

    def __enter__(self):
        return self

    def __exit__(self, *_):
        pass


class ClientTests(unittest.TestCase):
    def call(self, response, client=None, *, json_call=False):
        with patch("verifylivestate.client.build_opener") as factory:
            opener = factory.return_value
            if isinstance(response, Exception):
                opener.open.side_effect = response
            else:
                opener.open.return_value = response
            c = client or VerifyClient()
            try:
                result = c.check_json(TARGET, "/release", False) if json_call else c.check_text(TARGET, "Example Domain")
                return result, opener.open.call_args.args[0], factory
            finally:
                self.assertEqual(opener.open.call_count, 1)

    def test_default_anonymous_even_with_env_key(self):
        with patch.dict("os.environ", {"VLS_API_KEY": "synthetic-not-real"}):
            result, req, factory = self.call(Response(proof()))
        self.assertEqual(result.verdict, "PASS")
        self.assertEqual(result.receipt_id, RID)
        self.assertIsNone(req.get_header("Authorization"))
        self.assertEqual(req.full_url, ENDPOINT)
        self.assertEqual(req.method, "POST")
        self.assertEqual(json.loads(req.data), {"target_url": TARGET, "phase": "final",
            "checks": [{"type": "url_status", "expected": 200}, {"type": "output_contains", "expected": "Example Domain"}]})
        redirect = factory.call_args.args[0]
        self.assertIsNone(redirect.redirect_request(None, None, 302, "", {}, "https://elsewhere.com/"))

    def test_explicit_env_key_only_in_auth_header(self):
        for key in ("synthetic-free-key", "synthetic-prepaid-key"):
            with self.subTest(key=key), patch.dict("os.environ", {"VLS_API_KEY": key}):
                c = VerifyClient.from_env()
                result, req, _ = self.call(Response(proof()), c)
                self.assertEqual(result.verdict, "PASS")
                self.assertEqual(req.get_header("Authorization"), "Bearer " + key)
                self.assertNotIn(key.encode(), req.data)
                self.assertNotIn(key, repr(c))

    def test_json_typed_expected(self):
        result, req, _ = self.call(Response(proof("json_path_equals")), json_call=True)
        self.assertEqual(result.verdict, "PASS")
        self.assertIs(json.loads(req.data)["checks"][1]["expected"], False)
        self.assertEqual(json.loads(req.data)["checks"][1]["target"], "/release")

    def test_negative_and_halt(self):
        for status, verdict in (("FAIL", "FAIL"), ("UNOBSERVED", "HALT_AND_RECHECK")):
            p = proof()
            p["check_results"][1]["status"] = status
            p["verdict"] = verdict
            result, _, _ = self.call(Response(p))
            self.assertEqual(result.verdict, verdict)

    def test_unusable_receipt_rejected(self):
        changes = {"target_url": "https://elsewhere.com/", "phase": "baseline", "receipt_id": "invalid",
                   "receipt_url": "https://elsewhere.com/", "verdict": "FAIL", "resolved_status": 500,
                   "checked_at_utc": "2020-01-01T00:00:00Z", "canonical_sha256": "bad",
                   "reason": "Historical signature verified. No live recheck."}
        for k, v in changes.items():
            p = proof()
            p[k] = v
            with self.subTest(field=k), self.assertRaises(VerifyError):
                self.call(Response(p))
        p = proof()
        p["check_results"][1]["type"] = "json_path_equals"
        with self.assertRaises(VerifyError):
            self.call(Response(p))

    def test_redirect_oversize_nonjson_duplicate_rejected(self):
        for response in (Response(proof(), url="https://elsewhere.com/"), Response(proof(), mime="text/html"),
                         Response(b"x" * 65537), Response(b'{"verdict":"PASS","verdict":"FAIL"}')):
            with self.assertRaises(VerifyError):
                self.call(response)

    def test_payment_rate_and_errors_stop_once_without_leak(self):
        for status in (302, 401, 402, 403, 429, 500):
            with self.subTest(status=status), self.assertRaises(VerifyError) as exc:
                self.call(HTTPError(ENDPOINT, status, "private-key-like-value", None, None))
            self.assertNotIn("private-key-like-value", str(exc.exception))
        with self.assertRaises(VerifyError):
            self.call(URLError("private-key-like-value"))

    def test_invalid_inputs_no_network(self):
        with patch("verifylivestate.client.build_opener") as factory:
            c = VerifyClient()
            for target in ("http://example.com/", "https://127.0.0.1/", "https://x.internal/", "https://user:pass@example.com/",
                           "https://example.com/?q=secret", "https://example.com/#secret", "https://example.com:8443/",
                           "https://example.com/a/../b", "https://example.com/a%2fb", "https://example.com/\rtest"):
                with self.subTest(target=target), self.assertRaises(ValueError):
                    c.check_text(target, "marker")
            for pointer, scalar in (("bad", "x"), ("/a~2", "x"), ("/a", float("nan")), ("/a", None), ("/a", 2**60)):
                with self.assertRaises(ValueError):
                    c.check_json(TARGET, pointer, scalar)
            with patch.dict("os.environ", {"VLS_API_KEY": "bad\r\nheader"}), self.assertRaises(ValueError):
                VerifyClient.from_env()
            self.assertFalse(factory.called)


if __name__ == "__main__":
    unittest.main()

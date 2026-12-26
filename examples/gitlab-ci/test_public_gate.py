import copy
import datetime as dt
from email.message import Message
import http.client
import json
from pathlib import Path
import unittest
import urllib.error
from unittest.mock import patch
import verify_public_gate as g

CONFIG = {"target_url": "https://example.com/", "expected_text": "Example Domain"}
TIME = dt.datetime(2026, 12, 25, 14, 20, 0, tzinfo=dt.timezone.utc)
ID = "vls_" + "a" * 32

def proof():
    return {"receipt_id": ID, "receipt_url": "https://creatordeskai.com/verify/" + ID,
            "verdict": "PASS", "reason": "Synthetic example", "phase": "final",
            "target_url": CONFIG["target_url"], "resolved_status": 200, "canonical_sha256": None,
            "drift_detected": None, "checked_at_utc": "2026-12-25T14:20:00.000Z",
            "check_results": [{"index": 0, "type": "url_status", "status": "PASS", "reason": "fixture"},
                              {"index": 1, "type": "output_contains", "status": "PASS", "reason": "fixture"}]}

class Response:
    def __init__(self, data=None, status=200, url=g.ENDPOINT, content_type="application/json", partial=False):
        self.status, self.url = status, url
        self.headers = Message()
        self.headers["Content-Type"] = content_type
        if partial:
            self.headers["Content-Range"] = "bytes 0-50/100"
        self.body = json.dumps(proof()).encode() if data is None else data
        self.reads = []
    def geturl(self):
        return self.url
    def read(self, cap):
        self.reads.append(cap)
        return self.body[:cap]
    def __enter__(self):
        return self
    def __exit__(self, *args):
        return False

class Opener:
    def __init__(self, response=None, error=None):
        self.response, self.error, self.requests = response or Response(), error, []
    def open(self, req, timeout):
        self.requests.append((req, timeout))
        if self.error:
            raise self.error
        return self.response

def fixture(data=None, **kwargs):
    return Opener(Response(json.dumps(data).encode() if data is not None else None, **kwargs))

class GateTests(unittest.TestCase):
    def run_gate(self, o=None, config=None, clock=None):
        return g.run(CONFIG if config is None else config, o or fixture(), clock or (lambda: TIME))

    def test_exact_anonymous_request(self):
        o = fixture(); code, msg = self.run_gate(o)
        self.assertEqual((code, msg), (0, g.PASS))
        self.assertEqual(len(o.requests), 1)
        req, timeout = o.requests[0]
        self.assertEqual((req.full_url, req.get_method(), timeout), (g.ENDPOINT, "POST", 12))
        self.assertEqual(json.loads(req.data), {"target_url": CONFIG["target_url"], "phase": "final",
          "checks": [{"type": "url_status", "expected": 200}, {"type": "output_contains", "expected": "Example Domain"}]})
        self.assertEqual({k.lower(): v for k,v in req.header_items()}, {"content-type":"application/json",
          "accept":"application/json","cache-control":"no-store"})
        self.assertEqual(o.response.reads,[g.MAX_BODY + 1])

    def test_no_key_or_ci_token_from_environment(self):
        with patch.dict("os.environ", {"VLS_API_KEY": "synthetic-not-real",
                                       "CI_JOB_TOKEN": "synthetic-not-real", "HTTPS_PROXY": "http://example.test"}):
            o = fixture(); self.assertEqual(self.run_gate(o), (0,g.PASS))
            req = o.requests[0][0]
            self.assertNotIn("synthetic", str(req.header_items()))
            self.assertNotIn("synthetic", req.data.decode())

    def test_known_fail(self):
        p = proof(); p["verdict"]="FAIL";p["check_results"][1]["status"]="FAIL"
        self.assertEqual(self.run_gate(fixture(p)),(1,g.FAIL))

    def test_halt(self):
        p = proof();p["verdict"]="HALT_AND_RECHECK";p["check_results"][1]["status"]="UNOBSERVED"
        self.assertEqual(self.run_gate(fixture(p)),(1,g.UNKNOWN))

    def test_unobserved_status(self):
        p = proof();p["resolved_status"]=None;p["verdict"]="HALT_AND_RECHECK"
        p["check_results"][0]["status"]="UNOBSERVED";p["check_results"][1]["status"]="UNOBSERVED"
        self.assertEqual(self.run_gate(fixture(p)),(1,g.UNKNOWN))

    def test_status_failure(self):
        p = proof();p["resolved_status"]=404;p["verdict"]="FAIL"
        p["check_results"][0]["status"]="FAIL";p["check_results"][1]["status"]="FAIL"
        self.assertEqual(self.run_gate(fixture(p)),(1,g.FAIL))

    def test_no_redirect_handler(self):
        self.assertIsNone(g.NoRedirect().redirect_request(None,None,302,"redirect",{}, "https://evil.example"))

    def test_clock_backward(self):
        t=iter([TIME,TIME-dt.timedelta(seconds=1)])
        self.assertEqual(self.run_gate(clock=lambda:next(t)),(1,g.UNKNOWN))

    def test_elapsed_31_seconds(self):
        t=iter([TIME,TIME+dt.timedelta(seconds=31)])
        self.assertEqual(self.run_gate(clock=lambda:next(t)),(1,g.UNKNOWN))

def bad_response(name, **kwargs):
    def test(self):
        o = fixture(**kwargs)
        self.assertEqual(self.run_gate(o),(1,g.UNKNOWN));self.assertEqual(len(o.requests),1)
    setattr(GateTests,"test_response_"+name,test)

for x in (301,302,307,308,400,401,403,404,402,429,500,503):
    bad_response("http_"+str(x),status=x)
bad_response("different_url",url="https://example.com/")
bad_response("not_json",content_type="text/html")
bad_response("partial",partial=True)

def bad_proof(name, mutate):
    def test(self):
        p=proof();mutate(p);o=fixture(p)
        self.assertEqual(self.run_gate(o),(1,g.UNKNOWN));self.assertEqual(len(o.requests),1)
    setattr(GateTests,"test_proof_"+name,test)
for name, change in [
    ("missing_receipt",lambda p:p.pop("receipt_id")),("invalid_id",lambda p:p.update(receipt_id="bad")),
    ("wrong_receipt_url",lambda p:p.update(receipt_url="https://example.com/")),
    ("wrong_target",lambda p:p.update(target_url="https://other.example.com/")),
    ("wrong_phase",lambda p:p.update(phase="baseline")),("stale",lambda p:p.update(checked_at_utc="2026-12-25T14:19:00.000Z")),
    ("future",lambda p:p.update(checked_at_utc="2026-12-25T14:21:00.000Z")),
    ("bad_date",lambda p:p.update(checked_at_utc="2026-02-31T14:20:00.000Z")),
    ("local_time",lambda p:p.update(checked_at_utc="2026-12-25T14:20:00")),
    ("historical",lambda p:p.update(reason="Historical signature verified. No live recheck.")),
    ("unknown_verdict",lambda p:p.update(verdict="SURE")),("extra_key",lambda p:p.update(summary="unsupported")),
    ("drift",lambda p:p.update(drift_detected=False)),("bad_digest",lambda p:p.update(canonical_sha256="bad")),
    ("boolean_status",lambda p:p.update(resolved_status=True)),("status_conflict",lambda p:p.update(resolved_status=404)),
    ("missing_row",lambda p:p["check_results"].pop()),("swapped",lambda p:p["check_results"].reverse()),
    ("wrong_row_type",lambda p:p["check_results"][1].update(type="json_path_equals")),
    ("duplicate_row",lambda p:p["check_results"].__setitem__(1,copy.deepcopy(p["check_results"][0]))),
    ("boolean_index",lambda p:p["check_results"][0].update(index=False)),
    ("unknown_row",lambda p:p["check_results"][1].update(status="UNKNOWN")),
    ("row_reason_blank",lambda p:p["check_results"][1].update(reason=" ")),
    ("conflict_fail",lambda p:p["check_results"][1].update(status="FAIL")),
    ("conflict_halt",lambda p:p["check_results"][1].update(status="UNOBSERVED")),
]:
    bad_proof(name,change)

def invalid_cfg(name,change):
    def test(self):
        cfg=copy.deepcopy(CONFIG);change(cfg);o=fixture()
        self.assertEqual(self.run_gate(o,config=cfg),(1,g.UNKNOWN));self.assertEqual(o.requests,[])
    setattr(GateTests,"test_config_"+name,test)
for name,change in [
    ("query",lambda c:c.update(target_url="https://example.com/?token=foo")),
    ("private_ip",lambda c:c.update(target_url="https://127.0.0.1/")),
    ("nonpublic_suffix",lambda c:c.update(target_url="https://server.local/")),
    ("http",lambda c:c.update(target_url="http://example.com/")),
    ("userinfo",lambda c:c.update(target_url="https://user@example.com/")),
    ("traversal",lambda c:c.update(target_url="https://example.com/../path")),
    ("encoded",lambda c:c.update(target_url="https://example.com/a%2fb")),
    ("empty_text",lambda c:c.update(expected_text="")),
    ("control",lambda c:c.update(expected_text="Example\nDomain")),
    ("secret",lambda c:c.update(expected_text="Bearer synthetic-not-real")),
    ("email",lambda c:c.update(expected_text="person@example.test")),
    ("extra",lambda c:c.update(api_key="synthetic-not-real")),
]:
    invalid_cfg(name,change)

def invalid_body(name,raw):
    def test(self):
        o=Opener(Response(raw));self.assertEqual(self.run_gate(o),(1,g.UNKNOWN));self.assertEqual(len(o.requests),1)
    setattr(GateTests,"test_body_"+name,test)
for name,raw in [("empty",b""),("array",b"[]"),("oversize",b"x"*(g.MAX_BODY+1)),
                 ("invalid_utf8",b"\xff"),("duplicate",b'{"verdict":"PASS","verdict":"FAIL"}'),
                 ("nan",b'{"value":NaN}'),("broken",b'{"receipt_id":')]:
    invalid_body(name,raw)

def network_error(name,err):
    def test(self):
        o=Opener(error=err)
        self.assertEqual(self.run_gate(o),(1,g.UNKNOWN));self.assertEqual(len(o.requests),1)
    setattr(GateTests,"test_network_"+name,test)
network_error("timeout",TimeoutError("synthetic-private-data"))
network_error("url",urllib.error.URLError("synthetic-private-data"))
network_error("partial",http.client.IncompleteRead(b"synthetic",20))

class TemplateTests(unittest.TestCase):
    def test_copy_only_protected_manual_gate(self):
        here=Path(__file__).parent
        y=(here/"gitlab-ci.example.yml").read_text()
        self.assertEqual(y.count('$CI_PIPELINE_SOURCE == "web"'),2)
        self.assertEqual(y.count('$CI_COMMIT_REF_PROTECTED == "true"'),2)
        self.assertEqual(y.count("when: never"),2)
        self.assertIn("allow_failure: false",y);self.assertIn("retry: 0",y)
        self.assertIn("variables: false",y);self.assertIn("python3 -I examples/gitlab-ci/verify_public_gate.py",y)
        for forbidden in ("CI_JOB_TOKEN","VLS_API_KEY","merge_request_event","deploy:", "curl "):
            self.assertNotIn(forbidden,y)
        self.assertEqual(g.parse((here/"approved-public-check.json").read_bytes()),CONFIG)
        self.assertIn("not an MR merge-policy", (here/"README.md").read_text())

if __name__=="__main__":
    unittest.main()

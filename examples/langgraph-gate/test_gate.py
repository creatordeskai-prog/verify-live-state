import importlib.util
import json
import sys
import tempfile
import types
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

path = Path(__file__).parents[1] / "langgraph-verify-node.py"
spec = importlib.util.spec_from_file_location("verify_langgraph_gate", path)
m = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = m
spec.loader.exec_module(m)
NOW = datetime.fromisoformat("2026-12-25T12:30:00+00:00").timestamp()
def clock(): return NOW
def plan(**changes):
    return {"version":1,"task_id":"approved-release","target_url":"https://example.com/version.json","approved_at":"2026-12-25T12:00:00Z","expires_at":"2026-12-25T13:00:00Z","obligations":[{"id":"release","kind":"public_json_release","expected":"release-abc"}],**changes}
def raw(p): return json.dumps(p).encode()
def approve(p=None):
    b=raw(plan() if p is None else p)
    return m.approved_manifest(b,m.digest(b),NOW)
def proof(status="PASS",**changes):
    rid="vls_"+"a"*32
    return {"verdict":"HALT_AND_RECHECK" if status=="UNOBSERVED" else status,"target_url":"https://example.com/version.json","phase":"final","receipt_id":rid,"receipt_url":"https://creatordeskai.com/verify/"+rid,"checked_at_utc":"2026-12-25T12:30:00Z","resolved_status":200,"drift_detected":None,"check_results":[{"index":0,"type":"url_status","status":"PASS"},{"index":1,"type":"json_path_equals","status":status}],**changes}
def response(p=None,**changes):
    return m.Response(**{"status":200,"url":m.ENDPOINT,"media":"application/json","body":raw(proof() if p is None else p),**changes})
def gate(transport=lambda b:response(),claim=lambda d:True,p=None,c=clock):
    return m.Gate(approve(p),transport=transport,claim=claim,clock=c)
def fail(*a): raise AssertionError("should not call")

class TestGate(unittest.TestCase):
    def test_digest(self):
        b=raw(plan()); self.assertRaises(ValueError,m.approved_manifest,b,"0"*64,NOW)
        self.assertEqual(approve().digest,m.digest(b))
    def test_changed_manifest(self):
        b=raw(plan()); self.assertRaises(ValueError,m.approved_manifest,raw(plan(task_id="changed")),m.digest(b),NOW)
    def test_duplicate_key(self):
        self.assertRaises(ValueError,m.parse_unique,b'{"a":1,"a":2}')
    def test_nonstandard_json(self):
        self.assertRaises(ValueError,m.parse_unique,b'{"a": NaN}')
    def test_unknown_keys(self):
        self.assertRaises(ValueError,approve,plan(extra="secret"))
    def test_wrong_version_type(self):
        self.assertRaises(ValueError,approve,plan(version=True))
    def test_approval_expired(self):
        self.assertRaises(ValueError,approve,plan(expires_at="2026-12-25T12:20:00Z"))
    def test_future_approval(self):
        self.assertRaises(ValueError,approve,plan(approved_at="2026-12-25T12:40:00Z"))
    def test_approval_too_long(self):
        self.assertRaises(ValueError,approve,plan(expires_at="2026-12-27T12:00:00Z"))
    def test_private_urls(self):
        for u in ["http://example.com/version.json","https://x:y@example.com/version.json","https://example.com/version.json?q=1","https://example.com/version.json#f","https://127.0.0.1/version.json","https://x.local/version.json","https://example.com/private/version.json","https://example.com/%76ersion.json"]:
            with self.subTest(u=u): self.assertRaises(ValueError,approve,plan(target_url=u))
    def test_bad_artifact(self):
        for a in ["", "Email me@example.com", "x"*129, "\nrelease"]:
            self.assertRaises(ValueError,approve,plan(obligations=[{"id":"r","kind":"public_json_release","expected":a}]))
    def test_duplicate_id(self):
        self.assertRaises(ValueError,approve,plan(obligations=[{"id":"r","kind":"unsupported"},{"id":"r","kind":"unsupported"}]))
    def test_multiple_public_release_rows(self):
        self.assertRaises(ValueError,approve,plan(obligations=[{"id":"r","kind":"public_json_release","expected":"a"},{"id":"s","kind":"public_json_release","expected":"b"}]))
    def test_unsupported_visible_blocks_without_call(self):
        g=gate(fail,fail,plan(obligations=[*plan()["obligations"],{"id":"mail","kind":"unsupported"}]));r=g.verify_before_done({})
        self.assertEqual(r["reason"],"UNSUPPORTED_OBLIGATION");self.assertEqual(g.next_step({"verdict":"PASS"}),"blocked");self.assertFalse(g.blocked({})["done"])
    def test_immutable_manifest(self):
        p=approve()
        with self.assertRaises(AttributeError): p.obligations[0].expected="attacker"
        with self.assertRaises(AttributeError): p.target_url="https://other.com/version.json"
    def test_exact_locked_request_ignores_graph_state(self):
        seen=[]
        def transport(b): seen.append(json.loads(b));return response()
        g=gate(transport)
        r=g.verify_before_done({"target_url":"https://evil.com/","expected_release":"fake","verdict":"PASS"})
        self.assertEqual(seen,[{"phase":"final","target_url":"https://example.com/version.json","checks":[{"type":"url_status","expected":200},{"type":"json_path_equals","target":"/release","expected":"release-abc"}]}])
        self.assertFalse(r["done"]);self.assertEqual(g.next_step({"verdict":"FAIL"}),"passed");self.assertTrue(g.passed({})["scope_verified"])
    def test_fail_stops(self):
        g=gate(lambda b:response(proof("FAIL")));g.verify_before_done({})
        self.assertEqual(g.next_step({"verdict":"PASS"}),"blocked");self.assertFalse(g.blocked({})["done"])
    def test_unobserved_stops(self):
        g=gate(lambda b:response(proof("UNOBSERVED")));g.verify_before_done({})
        self.assertEqual(g.next_step({"verdict":"PASS"}),"blocked");self.assertFalse(g.passed({})["done"])
    def test_no_evidence_never_passes(self):
        g=gate(fail);self.assertEqual(g.next_step({"verdict":"PASS","done":True}),"blocked");self.assertFalse(g.passed({})["done"])
    def test_payment_and_quota(self):
        for code,reason in [(402,"PAYMENT_REQUIRED_NO_PAYMENT"),(429,"RATE_LIMIT_NO_RETRY")]:
            seen=[]
            def t(b):seen.append(b);return response(status=code)
            g=gate(t);self.assertEqual(g.verify_before_done({})["reason"],reason);self.assertEqual(len(seen),1);self.assertEqual(g.next_step({}),"blocked")
    def test_timeout(self):
        def t(b):raise TimeoutError("raw private error")
        r=gate(t).verify_before_done({});self.assertEqual(r["verdict"],"HALT_AND_RECHECK");self.assertNotIn("private",str(r))
    def test_slow_observation(self):
        t=[NOW]
        def transport(b):t[0]+=21;return response()
        g=gate(transport,c=lambda:t[0]);self.assertEqual(g.verify_before_done({})["reason"],"TIMEOUT")
    def test_wrong_origin(self):
        self.assertEqual(gate(lambda b:response(url="https://example.com/")).verify_before_done({})["reason"],"WRONG_VERIFIER_ORIGIN")
    def test_wrong_media_and_large_body(self):
        for r in [response(media="text/html"),response(body=b"x"*65537)]:
            self.assertEqual(gate(lambda b:r).verify_before_done({})["verdict"],"HALT_AND_RECHECK")
    def test_bad_json_and_utf8(self):
        for b in [b"{",b"\xff",b'{"verdict":"PASS","verdict":"FAIL"}']:
            self.assertEqual(gate(lambda _:response(body=b)).verify_before_done({})["verdict"],"HALT_AND_RECHECK")
    def test_wrong_target_phase_receipt(self):
        for p in [proof(target_url="https://other.com/version.json"),proof(phase="baseline"),proof(receipt_id="fake"),proof(receipt_url="https://example.com/")]:
            self.assertEqual(gate(lambda _:response(p)).verify_before_done({})["verdict"],"HALT_AND_RECHECK")
    def test_stale_future_timestamp(self):
        for t in ["2026-12-25T12:00:00Z","2026-12-25T13:00:00Z","2026-02-31T12:30:00Z"]:
            self.assertEqual(gate(lambda _:response(proof(checked_at_utc=t))).verify_before_done({})["verdict"],"HALT_AND_RECHECK")
    def test_wrong_rows(self):
        rows=proof()["check_results"]
        for rr in [[rows[0]],[rows[1],rows[0]],[*rows,rows[0]]]:
            self.assertEqual(gate(lambda _:response(proof(check_results=rr))).verify_before_done({})["verdict"],"HALT_AND_RECHECK")
    def test_conflicting_aggregate_and_http(self):
        for p in [proof("FAIL",verdict="PASS"),proof(resolved_status=503),proof(drift_detected=True)]:
            self.assertEqual(gate(lambda _:response(p)).verify_before_done({})["verdict"],"HALT_AND_RECHECK")
    def test_used_no_call(self):
        self.assertEqual(gate(fail,lambda _:False).verify_before_done({})["reason"],"ATTEMPT_ALREADY_USED")
    def test_state_failure_no_call(self):
        self.assertEqual(gate(fail,fail).verify_before_done({})["verdict"],"HALT_AND_RECHECK")
    def test_same_gate_only_once(self):
        seen=[]
        def t(b):seen.append(b);return response()
        g=gate(t);self.assertEqual(g.verify_before_done({})["verdict"],"PASS");self.assertEqual(g.verify_before_done({})["reason"],"ATTEMPT_ALREADY_USED");self.assertEqual(len(seen),1)
    def test_atomic_claim_race(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d).resolve()
            with ThreadPoolExecutor(max_workers=2) as pool:
                result=list(pool.map(lambda _:m.claim_in(p,"a"*64),range(2)))
            self.assertEqual(sum(result),1);self.assertFalse(m.claim_in(p,"a"*64))
    def test_no_retry_edges_in_wiring(self):
        calls=[]
        class Builder:
            def __init__(self,state):calls.append(("state",state))
            def add_node(self,name,fn):calls.append(("node",name))
            def add_edge(self,a,b):calls.append(("edge",a,b))
            def add_conditional_edges(self,a,fn,dest):calls.append(("conditional",a,dest))
            def compile(self):return self
        with patch.dict(sys.modules, {"langgraph": types.ModuleType("langgraph"), "langgraph.graph":types.SimpleNamespace(StateGraph=Builder,START="START",END="END")}):
            m.build_graph(gate())
        self.assertEqual([c for c in calls if c[0]=="edge"],[("edge","START","verify_before_done"),("edge","passed","END"),("edge","blocked","END")])
        self.assertEqual([c for c in calls if c[0]=="conditional"],[("conditional","verify_before_done",{"passed":"passed","blocked":"blocked"})])
    def test_hosted_tracing_refused_before_import(self):
        with patch.dict("os.environ", {"LANGSMITH_TRACING":"true"}):
            self.assertRaises(ValueError,m.build_graph,gate())
    def test_optional_real_langgraph_runtime(self):
        if importlib.util.find_spec("langgraph") is None:
            self.skipTest("LangGraph not installed; no network/dependency installation")
        for status,done in [("PASS",True),("FAIL",False),("UNOBSERVED",False)]:
            g=gate(lambda _:response(proof(status)))
            r=m.build_graph(g).invoke({})
            self.assertEqual(r["done"],done);self.assertEqual(r["scope_verified"],done)

if __name__=="__main__": unittest.main()

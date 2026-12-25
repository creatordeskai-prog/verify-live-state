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

path = Path(__file__).parents[1] / "crewai-guardrail.py"
spec = importlib.util.spec_from_file_location("verify_crewai_gate", path)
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
    return m.Gate(approve(p),transport=transport,claim=claim,clock=c,live_free=True)
def fail(*a): raise AssertionError("should not call")


def output(url="https://example.com/version.json"):
    return types.SimpleNamespace(raw=url)

class TestGate(unittest.TestCase):
    def test_digest(self):
        b=raw(plan()); self.assertRaises(ValueError,m.approved_manifest,b,"0"*64,NOW)
        self.assertEqual(approve().digest,m.digest(b))
    def test_changed_manifest(self):
        b=raw(plan()); self.assertRaises(ValueError,m.approved_manifest,raw(plan(task_id="changed")),m.digest(b),NOW)
    def test_duplicate_key_and_nonstandard_json(self):
        self.assertRaises(ValueError,m.parse_unique,b'{"a":1,"a":2}')
        self.assertRaises(ValueError,m.parse_unique,b'{"a": NaN}')
    def test_unknown_keys(self):
        self.assertRaises(ValueError,approve,plan(extra="secret"))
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
    def test_unsupported_blocks_before_call(self):
        g=gate(fail,fail,plan(obligations=[*plan()["obligations"],{"id":"mail","kind":"unsupported"}]))
        ok,msg=g.evaluate(output());self.assertFalse(ok);self.assertIn("UNSUPPORTED_OBLIGATION",msg);self.assertFalse(g.release_result(crew_completed=True,final_output=output())["done"])
    def test_missing_explicit_opt_in_blocks(self):
        g=m.Gate(approve(),transport=fail,claim=fail,clock=clock)
        self.assertFalse(g.evaluate(output())[0]);self.assertFalse(g.release_result(crew_completed=True,final_output=output())["done"])
    def test_immutable_manifest(self):
        p=approve()
        with self.assertRaises(AttributeError): p.obligations[0].expected="attacker"
        with self.assertRaises(AttributeError): p.target_url="https://other.com/version.json"
    def test_exact_locked_request_not_model_state(self):
        seen=[]
        def transport(b): seen.append(json.loads(b));return response()
        g=gate(transport);o=output();o.expected_release="fake";o.target_url="https://other.com/version.json"
        self.assertEqual(g.evaluate(o),(True,"https://example.com/version.json"))
        self.assertEqual(seen,[{"phase":"final","target_url":"https://example.com/version.json","checks":[{"type":"url_status","expected":200},{"type":"json_path_equals","target":"/release","expected":"release-abc"}]}])
        self.assertTrue(g.release_result(crew_completed=True,final_output=o)["scope_verified"])
    def test_wrong_candidate_never_calls(self):
        for o in [output("https://other.com/version.json"),output("https://example.com/version.json\nDone"),output(None),{}]:
            seen=[];g=gate(fail,lambda d:seen.append(d) or True)
            ok,msg=g.evaluate(o);self.assertFalse(ok);self.assertIn("CANDIDATE_SCOPE_MISMATCH",msg);self.assertEqual(len(seen),1)
    def test_fail_stops(self):
        g=gate(lambda b:response(proof("FAIL")));self.assertFalse(g.evaluate(output())[0]);r=g.release_result(crew_completed=True,final_output=output());self.assertEqual(r["verdict"],"FAIL");self.assertFalse(r["done"])
    def test_halt_stops(self):
        g=gate(lambda b:response(proof("UNOBSERVED")));self.assertFalse(g.evaluate(output())[0]);self.assertFalse(g.release_result(crew_completed=True,final_output=output())["scope_verified"])
    def test_no_guardrail_invocation_blocks(self):
        self.assertFalse(gate(fail).release_result(crew_completed=True,final_output=output())["done"])
    def test_host_failure_blocks_even_guardrail_pass(self):
        g=gate();self.assertTrue(g.evaluate(output())[0]);self.assertFalse(g.release_result(crew_completed=False,final_output=output())["done"])
    def test_changed_final_output_blocked(self):
        g=gate();self.assertTrue(g.evaluate(output())[0]);self.assertFalse(g.release_result(crew_completed=True,final_output=output("wrong"))["done"])
    def test_stale_at_release_blocks(self):
        t=[NOW];g=gate(c=lambda:t[0]);self.assertTrue(g.evaluate(output())[0]);t[0]+=121;self.assertFalse(g.release_result(crew_completed=True,final_output=output())["done"])
    def test_release_decision_once(self):
        g=gate();self.assertTrue(g.evaluate(output())[0]);self.assertTrue(g.release_result(crew_completed=True,final_output=output())["done"]);self.assertFalse(g.release_result(crew_completed=True,final_output=output())["done"])
    def test_payment_and_quota(self):
        for code,reason in [(402,"PAYMENT_REQUIRED_NO_PAYMENT"),(429,"RATE_LIMIT_NO_RETRY")]:
            seen=[]
            def t(b):seen.append(b);return response(status=code)
            g=gate(t);ok,msg=g.evaluate(output());self.assertFalse(ok);self.assertIn(reason,msg);self.assertEqual(len(seen),1)
    def test_timeout(self):
        def t(b):raise TimeoutError("raw private error")
        ok,msg=gate(t).evaluate(output());self.assertFalse(ok);self.assertNotIn("private",msg)
    def test_slow_observation(self):
        t=[NOW]
        def transport(b):t[0]+=21;return response()
        ok,msg=gate(transport,c=lambda:t[0]).evaluate(output());self.assertFalse(ok);self.assertIn("TIMEOUT",msg)
    def test_wrong_origin(self):
        self.assertFalse(gate(lambda b:response(url="https://example.com/")).evaluate(output())[0])
    def test_wrong_media_and_large_body(self):
        for r in [response(media="text/html"),response(body=b"x"*65537)]:
            self.assertFalse(gate(lambda b:r).evaluate(output())[0])
    def test_bad_json_and_utf8(self):
        for b in [b"{",b"\xff",b'{"verdict":"PASS","verdict":"FAIL"}']:
            self.assertFalse(gate(lambda _:response(body=b)).evaluate(output())[0])
    def test_wrong_target_phase_receipt(self):
        for p in [proof(target_url="https://other.com/version.json"),proof(phase="baseline"),proof(receipt_id="fake"),proof(receipt_url="https://example.com/")]:
            self.assertFalse(gate(lambda _:response(p)).evaluate(output())[0])
    def test_stale_future_timestamp(self):
        for t in ["2026-12-25T12:00:00Z","2026-12-25T13:00:00Z","2026-02-31T12:30:00Z"]:
            self.assertFalse(gate(lambda _:response(proof(checked_at_utc=t))).evaluate(output())[0])
    def test_wrong_rows(self):
        rows=proof()["check_results"]
        for rr in [[rows[0]],[rows[1],rows[0]],[*rows,rows[0]]]:
            self.assertFalse(gate(lambda _:response(proof(check_results=rr))).evaluate(output())[0])
    def test_conflicting_aggregate_and_http(self):
        for p in [proof("FAIL",verdict="PASS"),proof(resolved_status=503),proof(drift_detected=True)]:
            self.assertFalse(gate(lambda _:response(p)).evaluate(output())[0])
    def test_used_no_call(self):
        self.assertFalse(gate(fail,lambda _:False).evaluate(output())[0])
    def test_state_failure_no_call(self):
        self.assertFalse(gate(fail,fail).evaluate(output())[0])
    def test_same_gate_only_once(self):
        seen=[]
        def t(b):seen.append(b);return response()
        g=gate(t);self.assertTrue(g.evaluate(output())[0]);self.assertFalse(g.evaluate(output())[0]);self.assertEqual(len(seen),1);self.assertFalse(g.release_result(crew_completed=True,final_output=output())["done"])
    def test_atomic_claim_race(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d).resolve()
            with ThreadPoolExecutor(max_workers=2) as pool:
                result=list(pool.map(lambda _:m.claim_in(p,"a"*64),range(2)))
            self.assertEqual(sum(result),1);self.assertFalse(m.claim_in(p,"a"*64))
    def test_zero_retries_and_callable_wiring(self):
        import inspect
        class FakeTask:
            def __init__(self,**kw):self.kw=kw
        with patch.dict("os.environ",{"CREWAI_DISABLE_TELEMETRY":"true","OTEL_SDK_DISABLED":"true"}),patch.dict(sys.modules,{"crewai":types.SimpleNamespace(Task=FakeTask)}):
            t=m.guarded_task(None,gate())
        self.assertEqual(t.kw["guardrail_max_retries"],0)
        self.assertEqual(len(inspect.signature(t.kw["guardrail"]).parameters),1)
        self.assertNotIn("callback",t.kw);self.assertNotIn("output_file",t.kw)
        self.assertTrue(t.kw["guardrail"](output())[0])
    def test_telemetry_policy_required(self):
        with patch.dict("os.environ",{"CREWAI_DISABLE_TELEMETRY":"","OTEL_SDK_DISABLED":""}):
            self.assertRaises(ValueError,m.guarded_task,None,gate())
    def test_optional_actual_crewai_task_construction(self):
        if importlib.util.find_spec("crewai") is None:
            self.skipTest("CrewAI not installed; no network/dependency installation")
        with patch.dict("os.environ",{"CREWAI_DISABLE_TELEMETRY":"true","OTEL_SDK_DISABLED":"true"}):
            task=m.guarded_task(None,gate())
            self.assertEqual(task.guardrail_max_retries,0)
            self.assertTrue(task.guardrail(output())[0])
            # No Agent, Crew kickoff, model, actual task execution or network.

if __name__=="__main__": unittest.main()

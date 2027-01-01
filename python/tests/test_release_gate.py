"""Offline release gate checks; no tags in the real repo or publishing."""
import copy
import io
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest
import zipfile
import importlib.util

spec = importlib.util.spec_from_file_location("pypi_release_gate", Path(__file__).resolve().parents[1] / "tools/pypi_release_gate.py")
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)
SHA = "a" * 40
INPUT = dict(repo=g.REPO, actor=g.OWNER, event="workflow_dispatch", ref="refs/heads/main",
             attempt="1", sha=SHA, release_commit=SHA, release_tag="python-v0.1.0", ruleset_id="42", owner_ready="true",
             metadata={"project":{"name":g.PROJECT,"version":"0.1.0"}},
             readme="python -m pip install verifylivestate==0.1.0")
ENV = {"name":"pypi","protection_rules":[{"type":"required_reviewers","reviewers":[{"type":"User","reviewer":{"login":g.OWNER}}]}],
       "deployment_branch_policy":{"protected_branches":False,"custom_branch_policies":True}}
POLICIES = {"total_count":1,"branch_policies":[{"name":"main","type":"branch"}]}


class GateTests(unittest.TestCase):
    def test_exact_validated_inputs(self):
        self.assertEqual(g.release_inputs(**INPUT), "0.1.0")

    def test_wrong_event_repo_actor_ref_attempt_approval_commit_tag_and_readme(self):
        invalid = {"repo":"someone/else","actor":"other","event":"push","ref":"refs/heads/feature",
                   "attempt":"2","owner_ready":"false","ruleset_id":"../bad","sha":"b"*40,"release_commit":"HEAD","release_tag":"python-v9.0.0",
                   "readme":"It is not yet published on PyPI."}
        for field, value in invalid.items():
            with self.subTest(field=field), self.assertRaises(g.GateError):
                g.release_inputs(**{**INPUT,field:value})

    def test_protection_and_branch_policy(self):
        g.owner_environment(ENV,POLICIES)
        for e,p in [
            ({**ENV,"protection_rules":[]},POLICIES),
            ({**ENV,"deployment_branch_policy":None},POLICIES),
            (ENV,{"total_count":1,"branch_policies":[{"name":"*","type":"branch"}]}),
            (ENV,{"total_count":2,"branch_policies":[{"name":"main","type":"branch"},{"name":"*","type":"tag"}]}),
        ]:
            with self.assertRaises(g.GateError):
                g.owner_environment(e,p)
        e=copy.deepcopy(ENV)
        e["protection_rules"][0]["reviewers"].append({"type":"User","reviewer":{"login":"other"}})
        with self.assertRaises(g.GateError):
            g.owner_environment(e,POLICIES)

    def test_visible_protected_tag_rule_and_hidden_bypass_boundary(self):
        rule = {"id":42,"target":"tag","source_type":"Repository","source":g.REPO,
                "enforcement":"active","conditions":{"ref_name":{"include":["refs/tags/python-v*"],"exclude":[]}},
                "rules":[{"type":"update"},{"type":"deletion"}]}
        # Read-only response legitimately omits bypass_actors; owner readiness is separately required.
        g.protected_tag_rule(rule,"42")
        g.protected_tag_rule({**rule,"bypass_actors":[]},"42")
        for changed in (
            {**rule,"enforcement":"disabled"}, {**rule,"target":"branch"},
            {**rule,"conditions":{"ref_name":{"include":["refs/tags/python-v*"],"exclude":["refs/tags/python-v0.1.0"]}}},
            {**rule,"rules":[{"type":"update"}]},
            {**rule,"rules":[{"type":"update"},{"type":"deletion"},{"type":"creation"}]},
            {**rule,"bypass_actors":[{"actor_type":"RepositoryRole"}]},
            {**rule,"id":7},
        ):
            with self.assertRaises(g.GateError):
                g.protected_tag_rule(changed,"42")

    def test_wrong_metadata_and_old_readme(self):
        for md in [{"project":{"name":"other","version":"0.1.0"}},{"project":{"name":g.PROJECT,"version":"0.1.0rc1"}}]:
            with self.assertRaises(g.GateError):
                g.release_inputs(**{**INPUT,"metadata":md})
        with self.assertRaises(g.GateError):
            g.release_inputs(**{**INPUT,"readme":INPUT["readme"]+" It is not yet published on PyPI."})

    def test_exact_annotated_tag_local_fixture_only(self):
        # This creates synthetic tags in a temporary TEST repository, never user repo.
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            def git(*args):
                return subprocess.check_output(["git","-C",tmp,*args],stderr=subprocess.DEVNULL,text=True).strip()
            git("init")
            git("config","user.name","Offline test")
            git("config","user.email","fixture@example.invalid")
            git("commit","--allow-empty","-m","fixture")
            sha=git("rev-parse","HEAD")
            git("tag","python-v0.1.0")
            with self.assertRaises(g.GateError):
                g.tag_at_checkout("python-v0.1.0",sha,p)
            git("tag","-d","python-v0.1.0")
            git("tag","-a","python-v0.1.0","-m","fixture")
            self.assertEqual(g.tag_at_checkout("python-v0.1.0",sha,p),git("rev-parse","refs/tags/python-v0.1.0"))
            git("commit","--allow-empty","-m","new commit")
            with self.assertRaises(g.GateError):
                g.tag_at_checkout("python-v0.1.0",sha,p)

    def test_artifact_exact_names_metadata_and_hashes(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            data=b"Name: verifylivestate\nVersion: 0.1.0\n\n"
            with zipfile.ZipFile(p/"verifylivestate-0.1.0-py3-none-any.whl","w") as z:
                z.writestr("verifylivestate-0.1.0.dist-info/METADATA",data)
            with tarfile.open(p/"verifylivestate-0.1.0.tar.gz","w:gz") as t:
                info=tarfile.TarInfo("verifylivestate-0.1.0/PKG-INFO"); info.size=len(data); t.addfile(info,io.BytesIO(data))
            self.assertEqual(set(g.artifact_digests(p,"0.1.0")),{"wheel_sha256","sdist_sha256"})
            (p/"unexpected.whl").write_bytes(b"not a release")
            with self.assertRaises(g.GateError):
                g.artifact_digests(p,"0.1.0")


if __name__=="__main__":
    unittest.main()

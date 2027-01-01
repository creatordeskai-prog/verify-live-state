"""First Verify Python release gates. No release or network write operations."""
from __future__ import annotations

from email.parser import BytesParser
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tarfile
import tomllib
import zipfile

REPO = "creatordeskai-prog/verify-live-state"
OWNER = "creatordeskai-prog"
PROJECT = "verifylivestate"


class GateError(ValueError):
    pass


def require(ok: bool, message: str) -> None:
    if not ok:
        raise GateError(message)


def release_inputs(*, repo, actor, event, ref, attempt, sha, release_commit, release_tag, ruleset_id, owner_ready, metadata, readme):
    require(repo == REPO and actor == OWNER and event == "workflow_dispatch"
            and ref == "refs/heads/main" and attempt == "1",
            "Run once from the reviewed main branch, by the repository owner.")
    require(owner_ready == "true", "Owner must confirm PyPI readiness, environment/admin and tag bypass protections.")
    require(bool(re.fullmatch(r"[1-9]\d{0,18}", ruleset_id)), "Provide the reviewed tag ruleset ID.")
    require(bool(re.fullmatch(r"[a-f0-9]{40}", release_commit)) and sha == release_commit,
            "Approved commit must be the exact dispatch main commit.")
    name, version = metadata["project"]["name"], metadata["project"]["version"]
    require(name == PROJECT and bool(re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)", version)),
            "Package name or stable version is invalid.")
    require(release_tag == "python-v" + version, "Tag must exactly match package version.")
    require(f"python -m pip install {PROJECT}=={version}" in readme
            and "It is not yet published on PyPI." not in readme,
            "Release notes must document the versioned install command; do not ship stale source-only copy.")
    return version


def owner_environment(env, policies):
    require(env.get("name") == "pypi", "Required pypi environment is absent.")
    reviewers = [r for r in env.get("protection_rules", []) if r.get("type") == "required_reviewers"]
    require(len(reviewers) == 1 and len(reviewers[0].get("reviewers", [])) == 1
            and reviewers[0]["reviewers"][0].get("type") == "User"
            and reviewers[0]["reviewers"][0].get("reviewer", {}).get("login") == OWNER,
            "pypi environment must require the owner as its only reviewer.")
    require(env.get("deployment_branch_policy") == {"protected_branches": False, "custom_branch_policies": True},
            "Restrict the environment to an explicit main-only branch policy.")
    rows = policies.get("branch_policies", [])
    require(policies.get("total_count") == 1 and len(rows) == 1
            and rows[0].get("name") == "main" and rows[0].get("type") == "branch",
            "pypi environment must allow only the main branch.")


def protected_tag_rule(rule, ruleset_id: str):
    require(bool(re.fullmatch(r"[1-9]\d{0,18}", ruleset_id))
            and str(rule.get("id")) == ruleset_id
            and rule.get("target") == "tag" and rule.get("source_type") == "Repository"
            and rule.get("source") == REPO and rule.get("enforcement") == "active",
            "Expected an active repository tag ruleset.")
    ref = rule.get("conditions", {}).get("ref_name", {})
    require(ref.get("include") == ["refs/tags/python-v*"] and ref.get("exclude") == [],
            "Tag rule must target python-v* with no exclusions.")
    types = {r.get("type") for r in rule.get("rules", [])}
    require({"update", "deletion"} <= types and "creation" not in types,
            "Tag rule must prohibit updates/deletions without blocking creation.")
    # GitHub omits bypass_actors unless caller can write rulesets. Never add that
    # administration permission. Owner must check the UI's empty bypass list.
    if "bypass_actors" in rule:
        require(rule["bypass_actors"] == [], "Tag rule must have no bypass actors.")


def tag_at_checkout(tag: str, commit: str, repo: Path) -> str:
    require(bool(re.fullmatch(r"python-v\d+\.\d+\.\d+", tag)) and bool(re.fullmatch(r"[a-f0-9]{40}", commit)),
            "Invalid tag or commit.")
    def git(*args):
        try:
            return subprocess.check_output(["git", "-C", str(repo), *args], stderr=subprocess.DEVNULL, text=True).strip()
        except subprocess.CalledProcessError:
            raise GateError("Approved annotated tag not present in exact checkout.") from None
    ref = "refs/tags/" + tag
    obj = git("rev-parse", "--verify", ref)
    require(bool(re.fullmatch(r"[a-f0-9]{40}", obj))
            and git("cat-file", "-t", obj) == "tag"
            and git("rev-parse", "--verify", ref + "^{commit}") == commit
            and git("rev-parse", "HEAD") == commit,
            "Tag must be annotated and resolve to the exact approved checked-out commit.")
    return obj


def artifact_digests(dist: Path, version: str) -> dict:
    require(bool(re.fullmatch(r"\d+\.\d+\.\d+", version)), "Invalid version.")
    wheel = f"{PROJECT}-{version}-py3-none-any.whl"
    sdist = f"{PROJECT}-{version}.tar.gz"
    require({p.name for p in dist.iterdir()} == {wheel, sdist}
            and all((dist / n).is_file() and not (dist / n).is_symlink() for n in (wheel, sdist)),
            "Expected exactly one wheel and one sdist; unexpected artifacts rejected.")
    with zipfile.ZipFile(dist / wheel) as z:
        names = [n for n in z.namelist() if n == f"{PROJECT}-{version}.dist-info/METADATA"]
        require(len(names) == 1, "Wheel metadata missing or duplicated.")
        wm = BytesParser().parsebytes(z.read(names[0]))
    with tarfile.open(dist / sdist, "r:gz") as t:
        members = [m for m in t.getmembers() if m.name == f"{PROJECT}-{version}/PKG-INFO"]
        require(len(members) == 1 and members[0].isfile(), "sdist metadata missing or duplicated.")
        sm = BytesParser().parsebytes(t.extractfile(members[0]).read())
    for m in (wm, sm):
        require(m.get("Name") == PROJECT and m.get("Version") == version,
                "Distribution metadata does not match approval.")
    return {"wheel_sha256": hashlib.sha256((dist / wheel).read_bytes()).hexdigest(),
            "sdist_sha256": hashlib.sha256((dist / sdist).read_bytes()).hexdigest()}


def main():
    import argparse
    import os
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["prepare", "artifacts"])
    parser.add_argument("--root", type=Path, default=Path("."))
    parser.add_argument("--environment", type=Path)
    parser.add_argument("--branch-policies", type=Path)
    parser.add_argument("--tag-ruleset", type=Path)
    parser.add_argument("--version")
    args = parser.parse_args()
    if args.mode == "prepare":
        version = release_inputs(repo=os.environ["GITHUB_REPOSITORY"], actor=os.environ["GITHUB_ACTOR"],
            event=os.environ["GITHUB_EVENT_NAME"], ref=os.environ["GITHUB_REF"], attempt=os.environ["GITHUB_RUN_ATTEMPT"],
            sha=os.environ["GITHUB_SHA"], release_commit=os.environ["APPROVED_COMMIT"], release_tag=os.environ["APPROVED_TAG"],
            ruleset_id=os.environ["APPROVED_RULESET_ID"], owner_ready=os.environ["OWNER_READY"], metadata=tomllib.loads((args.root / "python/pyproject.toml").read_text()),
            readme=(args.root / "python/README.md").read_text())
        owner_environment(json.loads(args.environment.read_text()), json.loads(args.branch_policies.read_text()))
        protected_tag_rule(json.loads(args.tag_ruleset.read_text()), os.environ["APPROVED_RULESET_ID"])
        obj = tag_at_checkout(os.environ["APPROVED_TAG"], os.environ["APPROVED_COMMIT"], args.root)
        outputs = {"version": version, "tag_object": obj}
    else:
        outputs = artifact_digests(args.root / "python/dist", args.version)
    with open(os.environ["GITHUB_OUTPUT"], "a") as out:
        for key, value in outputs.items():
            print(f"{key}={value}", file=out)


if __name__ == "__main__":
    try:
        main()
    except (GateError, KeyError, OSError, TypeError, ValueError):
        raise SystemExit("Release gate failed: exact approved source, protected environment or artifact requirements not met.") from None

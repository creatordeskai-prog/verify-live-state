import contextlib
import io
import json
import os
import subprocess
import sys
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from verifylivestate.cli import main
from test_client import Response, proof


def cli(args):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        try:
            code = main(args)
        except SystemExit as exc:
            code = exc.code
    return code, out.getvalue(), err.getvalue()


class CliTests(unittest.TestCase):
    TEXT = ["text", "https://example.com/", "--expected", "Example Domain"]

    def test_pass_fail_and_unobserved(self):
        for status, verdict, exit_code in [("PASS", "PASS", 0), ("FAIL", "FAIL", 1),
                                            ("UNOBSERVED", "HALT_AND_RECHECK", 3)]:
            with self.subTest(verdict=verdict), patch("verifylivestate.client.build_opener") as f:
                p = proof()
                p["check_results"][1]["status"] = status
                p["verdict"] = verdict
                f.return_value.open.return_value = Response(p)
                code, output, err = cli(self.TEXT)
                self.assertEqual((code, json.loads(output)["verdict"], err), (exit_code, verdict, ""))
                self.assertEqual(f.return_value.open.call_count, 1)

    def test_json_preserves_boolean_and_string(self):
        for literal, expected in (("false", False), ('"false"', "false"), ("42", 42)):
            with self.subTest(literal=literal), patch("verifylivestate.client.build_opener") as f:
                f.return_value.open.return_value = Response(proof("json_path_equals"))
                code, out, _ = cli(["json", "https://example.com/", "--pointer", "/release", "--expected-json", literal])
                self.assertEqual(code, 0)
                body = json.loads(f.return_value.open.call_args.args[0].data)
                self.assertIs(type(body["checks"][1]["expected"]), type(expected))
                self.assertEqual(body["checks"][1]["expected"], expected)

    def test_anonymous_default_explicit_env_opt_in(self):
        key = "synthetic-key-never-in-output"
        for use_env in (False, True):
            with patch.dict(os.environ, {"VLS_API_KEY": key}), patch("verifylivestate.client.build_opener") as f:
                f.return_value.open.return_value = Response(proof())
                code, out, err = cli((["--use-env-key"] if use_env else []) + self.TEXT)
                self.assertEqual(code, 0)
                self.assertNotIn(key, out + err)
                req = f.return_value.open.call_args.args[0]
                self.assertEqual(req.get_header("Authorization"), "Bearer " + key if use_env else None)
                self.assertNotIn(key.encode(), req.data)

    def test_unavailable_no_payment_retry_or_body_echo(self):
        for problem in (HTTPError("https://api.creatordeskai.com/v1/verify-live-state", 402, "sensitive-canary", None, None),
                        URLError("sensitive-canary"), Response({"verdict": "PASS"})):
            with patch("verifylivestate.client.build_opener") as f:
                if isinstance(problem, Exception):
                    f.return_value.open.side_effect = problem
                else:
                    f.return_value.open.return_value = problem
                code, out, err = cli(self.TEXT)
                self.assertEqual(code, 3)
                self.assertEqual(json.loads(out)["receipt_id"], None)
                self.assertNotIn("sensitive-canary", out + err)
                self.assertEqual(f.return_value.open.call_count, 1)

    def test_no_network_for_invalid_args_and_explicit_key_absent(self):
        with patch("verifylivestate.client.build_opener") as f, patch.dict(os.environ, {"VLS_API_KEY": ""}):
            samples = [
                ["--api-key", "sensitive-canary"],
                ["--use-env-key"] + self.TEXT,
                ["text", "https://127.0.0.1/", "--expected", "marker"],
                ["text", "https://example.com/?token=sensitive-canary", "--expected", "marker"],
                ["json", "https://example.com/", "--pointer", "/release", "--expected-json", "not-json"],
                ["json", "https://example.com/", "--pointer", "/release", "--expected-json", "{}"],
                ["json", "https://example.com/", "--pointer", "/release", "--expected-json", "NaN"],
            ]
            for args in samples:
                with self.subTest(args=args):
                    code, out, err = cli(args)
                    self.assertEqual(code, 2)
                    self.assertNotIn("sensitive-canary", out + err)
            self.assertFalse(f.called)

    def test_installed_module_entrypoint(self):
        for argv, expected in [
            (["--help"], 0),
            (["--version"], 0),
            (["text", "https://127.0.0.1/", "--expected", "marker"], 2),
        ]:
            run = subprocess.run([sys.executable, "-m", "verifylivestate", *argv],
                                 capture_output=True, text=True, timeout=10)
            self.assertEqual(run.returncode, expected, run.stderr)
            self.assertNotIn("Traceback", run.stderr)


if __name__ == "__main__":
    unittest.main()

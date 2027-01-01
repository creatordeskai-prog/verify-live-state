"""Invoke actual installed framework tool classes with a synthetic REST transport."""
import json
from unittest.mock import patch
import unittest
from verifylivestate.langchain import make_verify_tool
from verifylivestate.crewai import VerifyLiveStateTool
from test_client import Response, proof


class IntegrationTests(unittest.TestCase):
    def test_langchain_actual_tool_anonymous(self):
        tool = make_verify_tool()
        with patch.dict("os.environ", {"VLS_API_KEY": "synthetic-do-not-use"}), patch("verifylivestate.client.build_opener") as f:
            f.return_value.open.return_value = Response(proof())
            result = tool.invoke({"target_url": "https://example.com/", "expected": "Example Domain"})
            self.assertEqual(result["verdict"], "PASS")
            self.assertEqual(f.return_value.open.call_count, 1)
            self.assertIsNone(f.return_value.open.call_args.args[0].get_header("Authorization"))

    def test_crewai_actual_tool_no_cache_and_json_type(self):
        tool = VerifyLiveStateTool()
        self.assertFalse(tool.cache_function({}, ""))
        with patch.dict("os.environ", {"VLS_API_KEY": "synthetic-do-not-use"}), patch("verifylivestate.client.build_opener") as f:
            f.return_value.open.return_value = Response(proof("json_path_equals"))
            result = json.loads(tool.run(target_url="https://example.com/", expected=False, mode="json", pointer="/release"))
            self.assertEqual(result["verdict"], "PASS")
            self.assertEqual(f.return_value.open.call_count, 1)
            req = f.return_value.open.call_args.args[0]
            self.assertIsNone(req.get_header("Authorization"))
            self.assertIs(json.loads(req.data)["checks"][1]["expected"], False)

    def test_both_tools_halt_on_missing_receipt(self):
        with patch("verifylivestate.client.build_opener") as factory:
            factory.return_value.open.return_value = Response({"verdict": "PASS"})
            args = {"target_url": "https://example.com/", "expected": "Example Domain"}
            self.assertEqual(make_verify_tool().invoke(args)["verdict"], "HALT_AND_RECHECK")
            self.assertEqual(json.loads(VerifyLiveStateTool().run(**args))["verdict"], "HALT_AND_RECHECK")
            self.assertEqual(factory.return_value.open.call_count, 2)


if __name__ == "__main__":
    unittest.main()

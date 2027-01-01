"""Run explicitly; one anonymous call, no LLM or paid API."""
import json
from verifylivestate.langchain import make_verify_tool

if __name__ == "__main__":
    result = make_verify_tool().invoke({"target_url": "https://example.com/", "expected": "Example Domain"})
    print(json.dumps(result))
    raise SystemExit(0 if result.get("verdict") == "PASS" else 1)

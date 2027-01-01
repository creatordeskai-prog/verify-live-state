"""Run explicitly with telemetry disabled; one anonymous call, no LLM."""
import json
import os
os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
os.environ["OTEL_SDK_DISABLED"] = "true"
from verifylivestate.crewai import VerifyLiveStateTool

if __name__ == "__main__":
    result = json.loads(VerifyLiveStateTool().run(target_url="https://example.com/", expected="Example Domain"))
    print(json.dumps(result))
    raise SystemExit(0 if result.get("verdict") == "PASS" else 1)

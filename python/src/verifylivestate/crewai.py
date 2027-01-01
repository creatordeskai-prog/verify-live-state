"""Optional CrewAI tool; returns JSON for the agent to inspect."""
from __future__ import annotations
import json
from typing import Callable
from crewai.tools import BaseTool
from pydantic import BaseModel
from ._tool import DESCRIPTION, PublicCheckInput, run_public_check


def _no_cache(arguments, result) -> bool:
    return False


class VerifyLiveStateTool(BaseTool):
    name: str = "verify_live_state"
    description: str = DESCRIPTION
    args_schema: type[BaseModel] = PublicCheckInput
    cache_function: Callable = _no_cache

    def _run(self, target_url: str, expected, mode: str = "text", pointer=None) -> str:
        return json.dumps(run_public_check(target_url, expected, mode, pointer))

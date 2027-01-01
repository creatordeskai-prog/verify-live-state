"""Optional LangChain tool factory. No API/model key or paid calls."""
from langchain_core.tools import StructuredTool
from ._tool import DESCRIPTION, PublicCheckInput, run_public_check


def make_verify_tool() -> StructuredTool:
    """Register with a host agent; host must bound calls and enforce result."""
    return StructuredTool.from_function(
        func=run_public_check, name="verify_live_state", description=DESCRIPTION,
        args_schema=PublicCheckInput,
    )

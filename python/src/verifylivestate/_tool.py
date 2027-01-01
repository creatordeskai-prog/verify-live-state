"""Shared schema for optional anonymous agent tools."""
from __future__ import annotations
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictFloat, StrictInt, StrictStr
from .client import VerifyClient, VerifyError

DESCRIPTION = ("Check HTTP 200 and independently specified exact public text or a typed JSON "
               "scalar at a public HTTPS URL. One anonymous REST check; no payment or retry. "
               "Do not provide credentials, private URLs or private data. PASS covers only the "
               "declared condition at observation time; FAIL or HALT must not be called done.")


class PublicCheckInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target_url: StrictStr = Field(max_length=2048, description="Public HTTPS URL without query, fragment or credentials")
    expected: StrictStr | StrictBool | StrictInt | StrictFloat = Field(description="Exact public text or JSON scalar; must be set independently of observation")
    mode: Literal["text", "json"] = Field(default="text", description="Literal text or typed JSON equality")
    pointer: StrictStr | None = Field(default=None, max_length=512, description="JSON Pointer required for json mode; omit for text")


def run_public_check(target_url: str, expected, mode: str = "text", pointer=None) -> dict:
    # Never pick up an environment key when a model invokes this tool.
    client = VerifyClient()
    try:
        if mode == "text" and pointer is None and isinstance(expected, str):
            receipt = client.check_text(target_url, expected)
        elif mode == "json" and pointer is not None:
            receipt = client.check_json(target_url, pointer, expected)
        else:
            raise ValueError("Invalid check mode or operands.")
        return receipt.to_dict()
    except (VerifyError, ValueError):
        return {"verdict": "HALT_AND_RECHECK", "reason": "No usable receipt. Stop; no payment or automatic retry.", "receipt_id": None}

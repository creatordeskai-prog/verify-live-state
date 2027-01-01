"""Explicit one-call CLI for public REST verification. No automatic actions."""
from __future__ import annotations

import argparse
from importlib import metadata
import json
import sys
from typing import Sequence

from .client import VerifyClient, VerifyError


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        # Never echo raw arguments: callers may have accidentally pasted a secret.
        self.print_usage(sys.stderr)
        self.exit(2, "Invalid arguments. See --help; public inputs only.\n")


def _parser() -> argparse.ArgumentParser:
    p = _Parser(
        prog="verifylivestate",
        description="One scoped public HTTPS check. No automatic retry or payment.",
    )
    try:
        version = metadata.version("verifylivestate")
    except metadata.PackageNotFoundError:
        version = "uninstalled source"
    p.add_argument("--version", action="version", version="%(prog)s " + version)
    p.add_argument("--use-env-key", action="store_true",
                   help="Explicitly use VLS_API_KEY for REST; may consume a prepaid check.")
    sub = p.add_subparsers(dest="command", required=True)
    text = sub.add_parser("text", help="HTTP 200 and exact literal public response text")
    text.add_argument("url", metavar="PUBLIC_HTTPS_URL")
    text.add_argument("--expected", required=True, help="Independently expected public text")
    contract = sub.add_parser("json", help="HTTP 200 and typed JSON scalar equality")
    contract.add_argument("url", metavar="PUBLIC_HTTPS_URL")
    contract.add_argument("--pointer", required=True, help="RFC 6901 JSON Pointer")
    contract.add_argument("--expected-json", required=True,
                          help="JSON scalar (string, Boolean or finite number), independently expected")
    return p


def _constant(_):
    raise ValueError("Non-JSON constant")


def _unverified(reason: str, code: int) -> int:
    print(json.dumps({"verdict": "HALT_AND_RECHECK", "reason": reason, "receipt_id": None},
                     separators=(",", ":")))
    return code


def main(argv: Sequence[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        client = VerifyClient.from_env() if args.use_env_key else VerifyClient()
        if args.command == "text":
            receipt = client.check_text(args.url, args.expected)
        else:
            value = json.loads(args.expected_json, parse_constant=_constant)
            receipt = client.check_json(args.url, args.pointer, value)
    except (ValueError, TypeError, RecursionError, OverflowError):
        return _unverified("Invalid public input or key configuration; no usable receipt.", 2)
    except VerifyError:
        return _unverified("Verification unavailable; no usable receipt, no payment or retry.", 3)
    print(json.dumps(receipt.to_dict(), separators=(",", ":")))
    return {"PASS": 0, "FAIL": 1, "HALT_AND_RECHECK": 3}[receipt.verdict]


if __name__ == "__main__":
    raise SystemExit(main())

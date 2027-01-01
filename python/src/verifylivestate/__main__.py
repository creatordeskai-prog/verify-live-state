"""Allow python -m verifylivestate without a second implementation."""
from .cli import main

if __name__ == "__main__":
    raise SystemExit(main())

"""Выгружает схему API в docs/openapi.json без запуска сервера.

Из backend/:
    uv run python scripts/export_openapi.py          — записать файл
    uv run python scripts/export_openapi.py --check  — проверить, что файл свежий
"""

import argparse
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
OUTPUT = BACKEND_DIR.parent / "docs" / "openapi.json"


def render_schema() -> str:
    sys.path.insert(0, str(BACKEND_DIR))
    from app.main import app

    return json.dumps(app.openapi(), ensure_ascii=False, indent=2) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true", help="не писать, а сверить")
    args = parser.parse_args()

    schema = render_schema()
    if args.check:
        current = OUTPUT.read_text(encoding="utf-8") if OUTPUT.exists() else ""
        if current != schema:
            print(
                "docs/openapi.json устарел: uv run python scripts/export_openapi.py",
                file=sys.stderr,
            )
            return 1
        print("docs/openapi.json свежий")
        return 0

    OUTPUT.write_text(schema, encoding="utf-8", newline="\n")
    print(f"записан {OUTPUT.relative_to(BACKEND_DIR.parent).as_posix()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

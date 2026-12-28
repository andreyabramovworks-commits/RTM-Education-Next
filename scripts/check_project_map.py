"""Fail when source files changed after the project graph was refreshed."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / "docs" / "project-map-state.json"
SOURCE_DIRS = ("app/src", "app/tests", "backend/app", "backend/tests", "backend/migrations", "deploy", "scripts")
EXTENSIONS = {".ts", ".tsx", ".py", ".sql", ".sh", ".yaml", ".yml", ".css"}
ROOT_FILES = ("compose.yaml", "app/vite.config.ts", "app/package.json", "backend/requirements.txt")


def snapshot() -> dict[str, str | int]:
    paths = sorted(
        path for directory in SOURCE_DIRS for path in (ROOT / directory).rglob("*")
        if path.is_file() and path.suffix in EXTENSIONS
        and not any(part in {"node_modules", ".venv", "__pycache__", "static"} for part in path.parts)
    )
    paths.extend(ROOT / name for name in ROOT_FILES if (ROOT / name).is_file())
    paths.sort()
    digest = hashlib.sha256()
    for path in paths:
        digest.update(path.relative_to(ROOT).as_posix().encode())
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return {"source_digest": digest.hexdigest(), "source_files": len(paths)}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true", help="Record the current source snapshot after refreshing graphify")
    args = parser.parse_args()
    current = snapshot()
    if args.write:
        STATE.write_text(json.dumps(current, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Project map snapshot updated: {current['source_files']} files")
        return 0
    if not STATE.exists() or json.loads(STATE.read_text(encoding="utf-8")) != current:
        print("Project map is stale. Run: powershell -File scripts/update_project_map.ps1")
        return 1
    print(f"Project map is current for {current['source_files']} source files")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

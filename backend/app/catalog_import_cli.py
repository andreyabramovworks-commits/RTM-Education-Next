"""Preview or run the one-time catalogue import from a private Sheet snapshot."""

import argparse
import json
from pathlib import Path

from sqlalchemy import select

from app.catalog_import import apply, classify_rows, preview
from app.db import SessionLocal
from app.models import Employee


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--actor-bitrix-id", type=int, default=36)
    args = parser.parse_args()
    records, warnings = classify_rows(json.loads(args.snapshot.read_text(encoding="utf-8")))
    if SessionLocal is None:
        raise RuntimeError("Database is not configured")
    with SessionLocal() as db:
        print(json.dumps(preview(db, records, warnings), ensure_ascii=False))
        if not args.apply:
            return
        actor = db.scalar(select(Employee).where(Employee.bitrix_id == args.actor_bitrix_id))
        if actor is None or actor.effective_role != "developer":
            raise RuntimeError("Developer account must sign in before import")
        print(json.dumps(apply(db, records, actor.id), ensure_ascii=False))


if __name__ == "__main__":
    main()

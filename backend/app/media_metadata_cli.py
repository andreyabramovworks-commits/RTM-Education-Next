"""Inspect existing uploaded videos; write missing durations only with --apply."""

import argparse
from pathlib import Path

from sqlalchemy import select

from app.db import SessionLocal
from app.media import probe_video_duration
from app.models import MediaAsset


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if SessionLocal is None:
        raise RuntimeError("Database is not configured")
    with SessionLocal() as db:
        rows = db.scalars(select(MediaAsset).where(MediaAsset.kind == "video",
            MediaAsset.source_type == "upload", MediaAsset.duration_seconds.is_(None))
            .with_for_update()).all()
        failures = 0
        for asset in rows:
            try:
                path = Path(asset.storage_path or "").resolve()
                if not path.is_relative_to(Path("/media").resolve()) or not path.is_file():
                    raise ValueError("Stored video is unavailable")
                duration = probe_video_duration(path)
                print(f"{asset.id}: {duration:.3f} seconds")
                if args.apply:
                    asset.duration_seconds = duration
            except Exception as exc:
                failures += 1
                print(f"{asset.id}: failed ({type(exc).__name__})")
        if args.apply:
            db.commit()
        print(f"Inspected {len(rows)} videos; failures {failures}; applied {args.apply}")
        if failures:
            raise SystemExit(1)


if __name__ == "__main__":
    main()

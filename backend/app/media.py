import re
import math
import subprocess
import time
import uuid
from functools import lru_cache
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qsl, urlparse
import requests

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from sqlalchemy import cast, select
from sqlalchemy.dialects.postgresql import JSONPATH
from sqlalchemy.orm import Session

from app.auth import current_employee
from app.db import get_db
from app.knowledge import granted_folder_ids, visible_article_ids
from app.models import (Article, ArticleRevision, Assignment, AssignmentCampaign, Employee,
                        FolderArticle, KnowledgeFolder, MediaAsset, AttemptQuestion, TestAttempt)
from app.permissions import ROLE_RANK, require_role

router = APIRouter(tags=["media"])
MEDIA_ROOT = Path("/media")
MAX_VIDEO_BYTES = 500 * 1024 * 1024
MAX_AUDIO_BYTES = 100 * 1024 * 1024
MAX_IMAGE_BYTES = 10 * 1024 * 1024
TYPES = {".mp4": ("video", "video/mp4"), ".webm": ("video", "video/webm"),
         ".mov": ("video", "video/quicktime"), ".mp3": ("audio", "audio/mpeg"),
         ".wav": ("audio", "audio/wav"), ".png": ("image", "image/png"),
         ".jpg": ("image", "image/jpeg"), ".jpeg": ("image", "image/jpeg"),
         ".webp": ("image", "image/webp")}


class RutubeVideo(BaseModel):
    url: str
    title: str = "Видео RUTUBE"


def rutube_embed_url(value: str) -> str:
    parsed = urlparse(value)
    if (parsed.scheme != "https" or parsed.hostname not in ("rutube.ru", "www.rutube.ru")
            or parsed.username or parsed.password or parsed.port or parsed.fragment):
        raise ValueError("Use a RUTUBE video URL")
    match = re.fullmatch(r"/(?:video/(private/)?|play/embed/|shorts/)([A-Za-z0-9]+)/?", parsed.path)
    if not match:
        raise ValueError("Unsupported RUTUBE video URL")
    params = parse_qsl(parsed.query, keep_blank_values=True)
    if params and (len(params) != 1 or params[0][0] != "p"
                   or not re.fullmatch(r"[A-Za-z0-9_-]{8,200}", params[0][1])):
        raise ValueError("Unsupported RUTUBE access key")
    if match.group(1) and not params:
        raise ValueError("Private RUTUBE video needs an access key")
    suffix = f"?p={params[0][1]}" if params else ""
    return f"https://rutube.ru/play/embed/{match.group(2)}/{suffix}"


def rutube_thumbnail(embed_url: str) -> str | None:
    return _cached_rutube_thumbnail(embed_url, int(time.time() // 30))


@lru_cache(maxsize=512)
def _cached_rutube_thumbnail(embed_url: str, _time_bucket: int) -> str | None:
    parsed = urlparse(embed_url)
    video_id = parsed.path.rstrip('/').split('/')[-1]
    if parsed.hostname != 'rutube.ru' or not re.fullmatch(r'[A-Za-z0-9]{32}', video_id):
        return None
    for endpoint in (f'https://rutube.ru/api/play/options/{video_id}/', f'https://rutube.ru/api/video/{video_id}/'):
        try:
            response = requests.get(endpoint, params={**dict(parse_qsl(parsed.query)), "_": _time_bucket},
                                    headers={"Accept": "application/json", "Cache-Control": "no-cache",
                                             "User-Agent": "Mozilla/5.0 (compatible; RTMEducation/1.0)"}, timeout=5)
            response.raise_for_status()
            thumbnail = response.json().get('thumbnail_url')
            url = urlparse(thumbnail or '')
            if url.scheme == 'https' and url.hostname in ('pic.rtbcdn.ru', 'pic.rutube.ru'):
                return thumbnail
        except (requests.RequestException, ValueError, TypeError):
            continue
    return None


def valid_signature(extension: str, header: bytes) -> bool:
    if extension == ".png":
        return header.startswith(b"\x89PNG\r\n\x1a\n")
    if extension in (".jpg", ".jpeg"):
        return header.startswith(b"\xff\xd8\xff")
    if extension == ".webp":
        return header.startswith(b"RIFF") and header[8:12] == b"WEBP"
    if extension in (".mp4", ".mov"):
        return len(header) >= 12 and header[4:8] == b"ftyp" and (extension != ".mov" or b"qt  " in header[:32])
    if extension == ".webm":
        return header.startswith(b"\x1a\x45\xdf\xa3")
    if extension == ".wav":
        return header.startswith(b"RIFF") and header[8:12] == b"WAVE"
    if extension == ".mp3":
        return header.startswith(b"ID3") or (len(header) >= 2 and header[0] == 0xff and header[1] & 0xe0 == 0xe0)
    return False


def probe_video_duration(path: Path) -> float:
    try:
        probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
            capture_output=True, text=True, timeout=15, check=True)
        duration = float(probe.stdout.strip())
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        raise HTTPException(422, "Video file cannot be played") from exc
    if not math.isfinite(duration) or duration <= 0 or duration > 24 * 3600:
        raise HTTPException(422, "Invalid video duration")
    return duration


def media_in_body(value: object, asset_id: str) -> bool:
    if isinstance(value, dict):
        attrs = value.get("attrs")
        return (value.get("type") in ("mediaEmbed", "articleImage") and isinstance(attrs, dict) and attrs.get("assetId") == asset_id) or any(
            media_in_body(item, asset_id) for item in value.values())
    if isinstance(value, list):
        return any(media_in_body(item, asset_id) for item in value)
    return False


def references_asset(column, asset_id: uuid.UUID):
    # JSONPath checks nested editor nodes in PostgreSQL; the UUID originates
    # from a validated route parameter, and no article bodies cross the wire.
    return column.op("@?")(cast(f'$.**.attrs ? (@.assetId == "{asset_id}")', JSONPATH))


def can_read_asset(db: Session, employee: Employee, asset: MediaAsset) -> bool:
    if ROLE_RANK.get(employee.effective_role, 0) >= ROLE_RANK["editor"]:
        return True
    if asset.kind == "image":
        folders = db.scalars(select(KnowledgeFolder)).all()
        granted = granted_folder_ids(db, employee, folders)
        if any(folder.id in granted and folder.cover_asset_id == asset.id for folder in folders):
            return True
        placements = db.scalars(select(FolderArticle)).all()
        visible = visible_article_ids(db, employee, folders, placements)
        by_id = {folder.id: folder for folder in folders}
        for placement in placements:
            if placement.article_id not in visible:
                continue
            cursor = placement.folder_id
            visited = set()
            while cursor in by_id and cursor not in visited:
                visited.add(cursor)
                folder = by_id[cursor]
                if folder.cover_asset_id == asset.id:
                    return True
                cursor = folder.parent_id
        attempt_ids = db.scalars(select(TestAttempt.id).join(Assignment,
            TestAttempt.assignment_id == Assignment.id).where(Assignment.employee_id == employee.id)).all()
        if attempt_ids:
            questions = db.scalars(select(AttemptQuestion).where(AttemptQuestion.attempt_id.in_(attempt_ids))).all()
            if any(question.image_asset_id == asset.id or any(
                option.get("image_asset_id") == str(asset.id) for option in question.options_snapshot)
                   for question in questions):
                return True
    folders = db.scalars(select(KnowledgeFolder)).all()
    placements = db.scalars(select(FolderArticle)).all()
    visible = visible_article_ids(db, employee, folders, placements)
    active_course_ids = set(db.scalars(select(AssignmentCampaign.target_id).join(Assignment,
        Assignment.campaign_id == AssignmentCampaign.id).where(Assignment.employee_id == employee.id,
        AssignmentCampaign.status == "active", AssignmentCampaign.target_type == "course",
        Assignment.status.notin_(["cancelled", "exempted"]))).all())
    assigned_article_ids = set(db.scalars(select(AssignmentCampaign.target_id).join(Assignment,
        Assignment.campaign_id == AssignmentCampaign.id).where(Assignment.employee_id == employee.id,
        AssignmentCampaign.status == "active", AssignmentCampaign.target_type == "course_article",
        Assignment.status.notin_(["cancelled", "exempted"]))).all())
    articles = db.scalars(select(Article).where(references_asset(Article.body, asset.id))).all()
    for article in articles:
        if article.id in visible or article.id in assigned_article_ids or article.owner_course_id in active_course_ids:
            if media_in_body(article.body, str(asset.id)):
                return True
    assigned_revision_ids = set(db.scalars(select(AssignmentCampaign.target_id).join(Assignment,
        Assignment.campaign_id == AssignmentCampaign.id).where(Assignment.employee_id == employee.id,
        AssignmentCampaign.status == "active", AssignmentCampaign.target_type == "article_revision",
        Assignment.status.notin_(["cancelled", "exempted"]))).all())
    if assigned_revision_ids:
        revisions = db.scalars(select(ArticleRevision).where(ArticleRevision.id.in_(assigned_revision_ids),
            references_asset(ArticleRevision.body_snapshot, asset.id))).all()
        if any(media_in_body(revision.body_snapshot, str(asset.id)) for revision in revisions):
            return True
    return False


@router.post("/admin/media/upload", status_code=201)
async def upload_media(kind: str = Form(), file: UploadFile = File(), db: Session = Depends(get_db),
                       actor: Employee = Depends(require_role("editor"))):
    original = Path(file.filename or "").name[:240]
    extension = Path(original).suffix.lower()
    if extension not in TYPES or TYPES[extension][0] != kind:
        raise HTTPException(422, "Unsupported media format")
    first = await file.read(32)
    if not valid_signature(extension, first):
        raise HTTPException(422, "File content does not match its format")
    limit = MAX_VIDEO_BYTES if kind == "video" else MAX_AUDIO_BYTES if kind == "audio" else MAX_IMAGE_BYTES
    asset_id = uuid.uuid4()
    MEDIA_ROOT.mkdir(parents=True, exist_ok=True)
    path = MEDIA_ROOT / str(asset_id)
    total = 0
    try:
        with path.open("xb") as output:
            chunk = first
            while chunk:
                total += len(chunk)
                if total > limit:
                    raise HTTPException(413, "Media file is too large")
                output.write(chunk)
                chunk = await file.read(1024 * 1024)
        duration = probe_video_duration(path) if kind == "video" else None
        asset = MediaAsset(id=asset_id, kind=kind, source_type="upload", original_filename=original,
            mime_type=TYPES[extension][1], byte_length=total, duration_seconds=duration, storage_path=str(path),
            created_by=actor.id, created_at=datetime.now(timezone.utc))
        db.add(asset)
        db.commit()
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return {"id": str(asset.id), "kind": asset.kind, "title": asset.original_filename,
            "source_type": asset.source_type}


@router.post("/admin/media/rutube", status_code=201)
def register_rutube(payload: RutubeVideo, db: Session = Depends(get_db),
                    actor: Employee = Depends(require_role("editor"))):
    try:
        embed_url = rutube_embed_url(payload.url)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    asset = MediaAsset(kind="video", source_type="rutube", original_filename=payload.title[:240].strip() or "Видео RUTUBE",
        rutube_url=embed_url, created_by=actor.id)
    db.add(asset)
    db.commit()
    return {"id": str(asset.id), "kind": asset.kind, "title": asset.original_filename,
            "source_type": asset.source_type}


@router.get("/media/{asset_id}/info")
def media_info(asset_id: uuid.UUID, db: Session = Depends(get_db), employee: Employee = Depends(current_employee)):
    asset = db.get(MediaAsset, asset_id)
    if asset is None or not can_read_asset(db, employee, asset):
        raise HTTPException(404)
    return {"id": str(asset.id), "kind": asset.kind, "source_type": asset.source_type,
            "title": asset.original_filename, "mime_type": asset.mime_type,
            "duration_seconds": asset.duration_seconds,
            "embed_url": asset.rutube_url if asset.source_type == "rutube" else None,
            "thumbnail_url": f"/education-next/api/media/{asset.id}/thumbnail" if asset.source_type == "rutube" and asset.rutube_url else None,
            "file_url": f"/education-next/api/media/{asset.id}" if asset.source_type == "upload" else None}


@router.get("/media/{asset_id}/thumbnail")
def media_thumbnail(asset_id: uuid.UUID, db: Session = Depends(get_db), employee: Employee = Depends(current_employee)):
    asset = db.get(MediaAsset, asset_id)
    if asset is None or asset.source_type != "rutube" or not asset.rutube_url or not can_read_asset(db, employee, asset):
        raise HTTPException(404)
    cover = rutube_thumbnail(asset.rutube_url)
    if not cover:
        raise HTTPException(404, "RUTUBE cover is unavailable")
    try:
        image = requests.get(cover, timeout=8, stream=True, allow_redirects=False)
        image.raise_for_status()
        media_type = image.headers.get("Content-Type", "").split(";", 1)[0].lower()
        if media_type not in ("image/jpeg", "image/png", "image/webp"):
            raise HTTPException(502, "Invalid RUTUBE cover format")
        chunks = []
        size = 0
        for chunk in image.iter_content(64 * 1024):
            size += len(chunk)
            if size > 3 * 1024 * 1024:
                raise HTTPException(502, "RUTUBE cover is too large")
            chunks.append(chunk)
        return Response(b"".join(chunks), media_type=media_type,
                        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})
    except requests.RequestException as exc:
        raise HTTPException(502, "RUTUBE cover could not be loaded") from exc
    finally:
        if "image" in locals():
            image.close()


@router.get("/media/{asset_id}")
def stream_media(asset_id: uuid.UUID, db: Session = Depends(get_db), employee: Employee = Depends(current_employee)):
    asset = db.get(MediaAsset, asset_id)
    if asset is None or asset.source_type != "upload" or not can_read_asset(db, employee, asset):
        raise HTTPException(404)
    path = MEDIA_ROOT / str(asset.id)
    if not path.is_file():
        raise HTTPException(503, "Media file is unavailable")
    return FileResponse(path, media_type=asset.mime_type, headers={"Cache-Control": "private, no-store"})

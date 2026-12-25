"""ACL-checked live Google document reads for article blocks."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.auth import current_employee
from app.db import get_db
from app.google_documents import GoogleReadError, read_document, read_document_image, read_spreadsheet
from app.knowledge import active_folders, active_placements, visible_article_ids
from app.models import Article, ArticleRevision, Assignment, AssignmentCampaign, Employee, FolderArticle, KnowledgeFolder
from app.onboarding_access import active_article_id
from app.permissions import ROLE_RANK, require_role


router = APIRouter(prefix="/google", tags=["google"])


def contains_source(value: object, file_id: str, kind: str) -> bool:
    if isinstance(value, dict):
        attrs = value.get("attrs")
        if value.get("type") == kind and isinstance(attrs, dict) and attrs.get("fileId") == file_id:
            return True
        return any(contains_source(item, file_id, kind) for item in value.values())
    if isinstance(value, list):
        return any(contains_source(item, file_id, kind) for item in value)
    return False


def source_ids(value: object) -> set[tuple[str, str]]:
    if isinstance(value, dict):
        attrs = value.get("attrs")
        found = {(value["type"], attrs["fileId"])} if value.get("type") in ("google_document", "google_spreadsheet") and isinstance(attrs, dict) and isinstance(attrs.get("fileId"), str) else set()
        return found.union(*(source_ids(item) for item in value.values()))
    if isinstance(value, list):
        return set().union(*(source_ids(item) for item in value))
    return set()


def can_read_article(db: Session, employee: Employee, article: Article) -> bool:
    if article.owner_course_id is None and article.deleted_at is not None:
        return False
    if ROLE_RANK.get(employee.effective_role, 0) >= ROLE_RANK["teacher"]:
        return True
    if active_article_id(db, employee) == article.id:
        return True
    folders = db.scalars(select(KnowledgeFolder)).all()
    placements = db.scalars(select(FolderArticle)).all()
    if article.id in visible_article_ids(db, employee, folders, placements):
        return True
    targets = [and_(AssignmentCampaign.target_type == "course_article", AssignmentCampaign.target_id == article.id)]
    if article.owner_course_id:
        targets.append(and_(AssignmentCampaign.target_type == "course",
                            AssignmentCampaign.target_id == article.owner_course_id))
    assignment = db.scalar(select(Assignment.id).join(AssignmentCampaign,
        Assignment.campaign_id == AssignmentCampaign.id).where(
        Assignment.employee_id == employee.id, AssignmentCampaign.status == "active",
        Assignment.status.notin_(["cancelled", "exempted"]),
        or_(*targets)).limit(1))
    return assignment is not None


def can_read_source(db: Session, employee: Employee, source_id: uuid.UUID, file_id: str, kind: str) -> bool:
    article = db.get(Article, source_id)
    if article is not None:
        return contains_source(article.body, file_id, kind) and can_read_article(db, employee, article)
    revision = db.get(ArticleRevision, source_id)
    if revision is None or not contains_source(revision.body_snapshot, file_id, kind):
        return False
    if ROLE_RANK.get(employee.effective_role, 0) >= ROLE_RANK["teacher"]:
        return True
    return db.scalar(select(Assignment.id).join(AssignmentCampaign,
        Assignment.campaign_id == AssignmentCampaign.id).where(
        Assignment.employee_id == employee.id, AssignmentCampaign.target_type == "article_revision",
        AssignmentCampaign.target_id == revision.id, AssignmentCampaign.status == "active",
        Assignment.status.notin_(["cancelled", "exempted"])).limit(1)) is not None


@router.get("/articles/{article_id}/documents/{file_id}")
def live_document(article_id: uuid.UUID, file_id: str, db: Session = Depends(get_db),
                  employee: Employee = Depends(current_employee)):
    if not can_read_source(db, employee, article_id, file_id, "google_document"):
        raise HTTPException(404)
    try:
        data = read_document(file_id)
    except GoogleReadError as exc:
        raise HTTPException(503, "Google document is unavailable") from exc
    return {key: data[key] for key in ("title", "revision_id", "blocks", "fetched_at")}


@router.get("/articles/{article_id}/spreadsheets/{file_id}")
def live_spreadsheet(article_id: uuid.UUID, file_id: str, db: Session = Depends(get_db),
                     employee: Employee = Depends(current_employee)):
    if not can_read_source(db, employee, article_id, file_id, "google_spreadsheet"):
        raise HTTPException(404)
    try:
        data = read_spreadsheet(file_id)
    except GoogleReadError as exc:
        raise HTTPException(503, "Google spreadsheet is unavailable") from exc
    return {key: data[key] for key in ("title", "revision_id", "blocks", "fetched_at")}


@router.get("/articles/{article_id}/documents/{file_id}/images/{object_id}")
def live_document_image(article_id: uuid.UUID, file_id: str, object_id: str, db: Session = Depends(get_db),
                        employee: Employee = Depends(current_employee)):
    if not can_read_source(db, employee, article_id, file_id, "google_document"):
        raise HTTPException(404)
    try:
        data, media_type = read_document_image(file_id, object_id)
    except GoogleReadError as exc:
        raise HTTPException(503, "Google document image is unavailable") from exc
    return Response(content=data, media_type=media_type, headers={"Cache-Control": "private, max-age=300"})


@router.get("/admin/documents/{file_id}/verify")
def verify_document(file_id: str, _actor: Employee = Depends(require_role("editor"))):
    try:
        data = read_document(file_id)
    except GoogleReadError as exc:
        if getattr(exc.__cause__, "response", None) is not None and exc.__cause__.response.status_code == 403:
            raise HTTPException(403, "Google denied API access to this document") from exc
        raise HTTPException(503, "Google document is unavailable") from exc
    return {key: data[key] for key in ("file_id", "title", "revision_id", "fetched_at")}


@router.get("/admin/sources")
def knowledge_sources(db: Session = Depends(get_db), _actor: Employee = Depends(require_role("editor"))):
    active_ids = {row.article_id for row in active_placements(db, active_folders(db))}
    articles = db.scalars(select(Article).where(Article.owner_course_id.is_(None),
        Article.id.in_(active_ids)).order_by(Article.title)).all()
    return [{"article_id": str(article.id), "article_title": article.title, "file_id": file_id,
             "source_kind": kind, "source_url": f"https://docs.google.com/{'document' if kind == 'google_document' else 'spreadsheets'}/d/{file_id}/edit"}
            for article in articles for kind, file_id in sorted(source_ids(article.body))]

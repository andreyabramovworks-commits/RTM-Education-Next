import uuid
from copy import deepcopy
from datetime import date, datetime, timezone
from types import SimpleNamespace

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import and_, any_, func, or_, select
from sqlalchemy.orm import Session, load_only

from app.auth import current_employee
from app.catalog_import import apply as apply_catalog_import, preview as preview_catalog_import, read_catalog
from app.db import get_db
from app.copying import clone_test_content
from app.google_documents import GoogleReadError, snapshot_google_nodes
from app.models import Article, ArticleRevision, Course, Department, Employee, FolderArticle, KnowledgeFolder, KnowledgeGrant, MediaAsset, TestDefinition
from app.permissions import require_role

router = APIRouter(tags=["knowledge"])

WORKFLOW_STATUSES = {"planned", "draft", "development", "approval", "test_development",
                     "test_approval", "ready", "active", "inactive", "rework"}


@router.get("/admin/knowledge/test-sources")
def test_sources(db: Session = Depends(get_db), _actor: Employee = Depends(require_role("editor"))):
    """Tests available to copy into a new article revision."""
    tests = db.scalars(select(TestDefinition).order_by(TestDefinition.title)).all()
    course_ids = {row.owner_course_id for row in tests if row.owner_course_id}
    revision_ids = {row.article_revision_id for row in tests if row.article_revision_id}
    courses = {row.id: row for row in db.scalars(select(Course).where(Course.id.in_(course_ids))).all()} if course_ids else {}
    revisions = {row.id: row for row in db.scalars(select(ArticleRevision).where(ArticleRevision.id.in_(revision_ids))).all()} if revision_ids else {}
    article_ids = {row.article_id for row in revisions.values()}
    articles = {row.id: row for row in db.scalars(select(Article).where(Article.id.in_(article_ids))).all()} if article_ids else {}
    result = []
    for test in tests:
        if test.owner_course_id in courses:
            result.append({"id": str(test.id), "title": test.title, "source": "course",
                           "source_title": courses[test.owner_course_id].title})
        elif test.article_revision_id in revisions:
            revision = revisions[test.article_revision_id]
            article = articles.get(revision.article_id)
            if article and article.deleted_at is None and revision.deleted_at is None:
                result.append({"id": str(test.id), "title": test.title, "source": "knowledge",
                               "source_title": f"{article.title} · {revision.title or 'редакция № ' + str(revision.revision_no)}"})
    return result


@router.get("/admin/knowledge/articles/{article_id}/draft-tests")
def list_article_test_drafts(article_id: uuid.UUID, db: Session = Depends(get_db),
                             actor: Employee = Depends(require_role("editor"))):
    article = db.get(Article, article_id)
    if not article or article.deleted_at is not None:
        raise HTTPException(404)
    rows = db.scalars(select(TestDefinition).where(TestDefinition.draft_article_id == article_id,
        TestDefinition.created_by == actor.id).order_by(TestDefinition.updated_at.desc())).all()
    return [{"id": str(row.id), "title": row.title, "updated_at": row.updated_at.isoformat()} for row in rows]


@router.post("/admin/knowledge/articles/{article_id}/draft-tests", status_code=201)
def create_article_test_draft(article_id: uuid.UUID, db: Session = Depends(get_db),
                              actor: Employee = Depends(require_role("editor"))):
    article = db.get(Article, article_id)
    if not article or article.deleted_at is not None or article.owner_course_id is not None:
        raise HTTPException(404)
    draft = TestDefinition(draft_article_id=article_id, title=f"Тест редакции: {article.title}", reward_points=1, created_by=actor.id)
    db.add(draft)
    db.commit()
    return {"id": str(draft.id), "title": draft.title}


class CatalogImportConfirmation(BaseModel):
    confirmed: bool


@router.get("/admin/knowledge/catalog-import/preview")
def catalog_import_preview(db: Session = Depends(get_db), employee: Employee = Depends(require_role("admin"))):
    records, warnings = read_catalog()
    return preview_catalog_import(db, records, warnings)


@router.post("/admin/knowledge/catalog-import")
def catalog_import_confirm(body: CatalogImportConfirmation, db: Session = Depends(get_db),
                           employee: Employee = Depends(require_role("admin"))):
    if not body.confirmed:
        raise HTTPException(400, "Подтвердите однократный импорт")
    records, warnings = read_catalog()
    try:
        result = apply_catalog_import(db, records, employee.id)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {**result, "warnings": warnings}


class NewFolder(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: str = Field(default="", max_length=20000)
    parent_id: uuid.UUID | None = None


class FolderCover(BaseModel):
    asset_id: uuid.UUID | None


class WorkflowStatusChange(BaseModel):
    status: str


class NewArticle(BaseModel):
    folder_id: uuid.UUID
    title: str = Field(min_length=1, max_length=240)
    summary: str = Field(default="", max_length=20000)
    is_video: bool = False


class EditArticle(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    summary: str = Field(max_length=20000)
    body: dict
    is_video: bool = False
    row_version: int = Field(ge=1)


class AccessGrant(BaseModel):
    target_type: str = Field(pattern="^(folder|article)$")
    target_id: uuid.UUID
    subject_type: str = Field(pattern="^(employee|department|subdepartment|department_head)$")
    subject_id: str = Field(min_length=1, max_length=64)


class PublishRevision(BaseModel):
    revision_date: date
    title: str | None = Field(default=None, max_length=240)
    description: str = Field(min_length=1, max_length=20000)
    row_version: int = Field(ge=1)
    completion_mode: str = Field(default="acknowledge", pattern="^(acknowledge|full_test)$")
    copy_test_id: uuid.UUID | None = None
    draft_test_id: uuid.UUID | None = None


class WithdrawRevision(BaseModel):
    reason: str = Field(min_length=1, max_length=20000)
    confirmed: bool


class MoveArticle(BaseModel):
    folder_id: uuid.UUID
    confirmed: bool
    title: str | None = Field(default=None, min_length=1, max_length=240)


class MoveFolder(BaseModel):
    parent_id: uuid.UUID | None
    confirmed: bool
    title: str | None = Field(default=None, min_length=1, max_length=240)


class FolderOrder(BaseModel):
    parent_id: uuid.UUID | None = None
    folder_ids: list[uuid.UUID] = Field(min_length=1)


class PreviewMove(BaseModel):
    target_type: str = Field(pattern="^(article|folder)$")
    target_id: uuid.UUID
    destination_id: uuid.UUID | None = None
    title: str | None = Field(default=None, min_length=1, max_length=240)


class CopyKnowledge(BaseModel):
    target_type: str = Field(pattern="^(article|folder)$")
    target_id: uuid.UUID
    destination_id: uuid.UUID | None = None
    title: str | None = Field(default=None, max_length=240)
    confirmed: bool = False


class TrashKnowledge(BaseModel):
    target_type: str = Field(pattern="^(article|folder)$")
    target_id: uuid.UUID
    confirmed: bool = False


class RestoreKnowledge(BaseModel):
    target_type: str = Field(pattern="^(article|folder)$")
    target_id: uuid.UUID
    destination_id: uuid.UUID | None = None
    title: str | None = Field(default=None, max_length=240)
    confirmed: bool = False


class BulkItem(BaseModel):
    target_type: str = Field(pattern="^(article|folder)$")
    target_id: uuid.UUID


class BulkKnowledge(BaseModel):
    action: str = Field(pattern="^(move|copy|trash|grant)$")
    items: list[BulkItem] = Field(min_length=1, max_length=200)
    destination_id: uuid.UUID | None = None
    subject_type: str | None = Field(default=None, pattern="^(employee|department|subdepartment|department_head)$")
    subject_id: str | None = None
    confirmed: bool = False


def folder_data(folder: KnowledgeFolder) -> dict:
    return {"id": str(folder.id), "parent_id": str(folder.parent_id) if folder.parent_id else None,
            "title": folder.title, "description": folder.description, "sort_order": folder.sort_order,
            "workflow_status": folder.workflow_status,
            "cover_asset_id": str(folder.cover_asset_id) if folder.cover_asset_id else None}


def active_folders(db: Session) -> list[KnowledgeFolder]:
    rows = db.scalars(select(KnowledgeFolder)).all()
    by_id = {row.id: row for row in rows}
    valid: dict[uuid.UUID, bool] = {}

    def visible(folder_id: uuid.UUID, visiting: set[uuid.UUID]) -> bool:
        if folder_id in valid:
            return valid[folder_id]
        row = by_id.get(folder_id)
        if row is None or row.deleted_at is not None or folder_id in visiting:
            return False
        result = row.parent_id is None or visible(row.parent_id, visiting | {folder_id})
        valid[folder_id] = result
        return result

    return [row for row in rows if visible(row.id, set())]


def active_placements(db: Session, folders: list[KnowledgeFolder]) -> list[FolderArticle]:
    folder_ids = {folder.id for folder in folders}
    if not folder_ids:
        return []
    return db.scalars(select(FolderArticle).join(Article, Article.id == FolderArticle.article_id)
        .where(FolderArticle.folder_id == any_(list(folder_ids)), Article.deleted_at.is_(None))).all()


def require_active_folder(db: Session, folder_id: uuid.UUID) -> KnowledgeFolder:
    folder = next((row for row in active_folders(db) if row.id == folder_id), None)
    if folder is None:
        raise HTTPException(404, "Папка не найдена")
    return folder


def require_active_article(db: Session, article_id: uuid.UUID) -> tuple[Article, FolderArticle]:
    article = db.get(Article, article_id)
    placement = db.get(FolderArticle, article_id)
    if article is None or article.owner_course_id is not None or article.deleted_at is not None or placement is None:
        raise HTTPException(404, "Статья не найдена")
    require_active_folder(db, placement.folder_id)
    return article, placement


def ensure_name_available(db: Session, parent_id: uuid.UUID | None, title: str,
                          except_type: str | None = None, except_id: uuid.UUID | None = None) -> None:
    """Prevent an implicit overwrite or ambiguous name in a destination folder."""
    normalized = title.strip().casefold()
    folders = active_folders(db)
    if parent_id is not None and not any(folder.id == parent_id for folder in folders):
        raise HTTPException(404, "Папка назначения не найдена")
    for folder in folders:
        if folder.parent_id != parent_id:
            continue
        if folder.title.strip().casefold() == normalized and (except_type != "folder" or folder.id != except_id):
            raise HTTPException(409, "В этой папке уже есть объект с таким именем. Выберите другое имя или расположение")
    if parent_id is None:
        return
    rows = db.execute(select(Article, FolderArticle).join(FolderArticle, FolderArticle.article_id == Article.id)
                      .where(FolderArticle.folder_id == parent_id, Article.owner_course_id.is_(None),
                             Article.deleted_at.is_(None))).all()
    for article, _placement in rows:
        if article.title.strip().casefold() == normalized and (except_type != "article" or article.id != except_id):
            raise HTTPException(409, "В этой папке уже есть объект с таким именем. Выберите другое имя или расположение")


def copy_plan(db: Session, payload: CopyKnowledge) -> tuple[str, list[KnowledgeFolder], list[Article], dict[uuid.UUID, uuid.UUID]]:
    if payload.destination_id:
        require_active_folder(db, payload.destination_id)
    folders: list[KnowledgeFolder] = []
    articles: list[Article] = []
    placements: dict[uuid.UUID, uuid.UUID] = {}
    if payload.target_type == "article":
        if payload.destination_id is None:
            raise HTTPException(422, "Для статьи выберите папку назначения")
        article, placement = require_active_article(db, payload.target_id)
        articles = [article]
        placements[article.id] = placement.folder_id
        source_title = article.title
    else:
        source = require_active_folder(db, payload.target_id)
        all_folders = active_folders(db)
        children: dict[uuid.UUID, list[KnowledgeFolder]] = {}
        for folder in all_folders:
            if folder.parent_id is not None:
                children.setdefault(folder.parent_id, []).append(folder)
        queue = [source]
        seen: set[uuid.UUID] = set()
        while queue:
            folder = queue.pop(0)
            if folder.id in seen:
                raise HTTPException(409, "В дереве папок обнаружен цикл")
            seen.add(folder.id)
            folders.append(folder)
            queue.extend(children.get(folder.id, []))
        rows = db.execute(select(Article, FolderArticle).join(FolderArticle,
            FolderArticle.article_id == Article.id).where(FolderArticle.folder_id.in_(seen),
            Article.owner_course_id.is_(None), Article.deleted_at.is_(None))).all()
        articles = [article for article, _placement in rows]
        placements = {article.id: placement.folder_id for article, placement in rows}
        source_title = source.title
    if len(folders) + len(articles) > 2000:
        raise HTTPException(422, "Слишком большое дерево для одной операции: максимум 2000 объектов")
    title = (payload.title if payload.title is not None else source_title).strip()
    if not title:
        raise HTTPException(422, "Укажите название копии")
    ensure_name_available(db, payload.destination_id, title)
    return title, folders, articles, placements


@router.post("/admin/knowledge/copy-preview")
def preview_copy(payload: CopyKnowledge, db: Session = Depends(get_db),
                 _actor: Employee = Depends(require_role("admin"))):
    title, folders, articles, _placements = copy_plan(db, payload)
    return {"title": title, "folder_count": len(folders), "article_count": len(articles),
            "destination_id": str(payload.destination_id) if payload.destination_id else None,
            "access": "Разрешения исходных объектов не копируются; доступ определяется папкой назначения"}


def insert_copy(db: Session, payload: CopyKnowledge, actor: Employee, title: str,
                folders: list[KnowledgeFolder], articles: list[Article],
                placements: dict[uuid.UUID, uuid.UUID]) -> dict:
    folder_ids: dict[uuid.UUID, uuid.UUID] = {}
    if payload.target_type == "folder":
        for index, source in enumerate(folders):
            copy_parent_id = payload.destination_id if index == 0 else folder_ids[source.parent_id]
            next_order = (db.scalar(select(func.max(KnowledgeFolder.sort_order)).where(KnowledgeFolder.parent_id == copy_parent_id)) or 0) + 1
            duplicate = KnowledgeFolder(parent_id=copy_parent_id,
                title=title if index == 0 else source.title, description=source.description,
                cover_asset_id=source.cover_asset_id, sort_order=next_order)
            db.add(duplicate)
            db.flush()
            folder_ids[source.id] = duplicate.id
    copied_articles: list[str] = []
    for source in articles:
        duplicate = Article(owner_course_id=None, copied_from_article_id=source.id,
            title=title if payload.target_type == "article" else source.title,
            summary=source.summary, body=deepcopy(source.body), created_by=actor.id)
        db.add(duplicate)
        db.flush()
        destination = payload.destination_id if payload.target_type == "article" else folder_ids[placements[source.id]]
        db.add(FolderArticle(article_id=duplicate.id, folder_id=destination))
        copied_articles.append(str(duplicate.id))
    return {"target_type": payload.target_type,
            "id": str(folder_ids[payload.target_id]) if payload.target_type == "folder" else copied_articles[0],
            "folder_count": len(folders), "article_count": len(articles)}


@router.post("/admin/knowledge/copy", status_code=201)
def copy_knowledge(payload: CopyKnowledge, db: Session = Depends(get_db),
                   actor: Employee = Depends(require_role("admin"))):
    if not payload.confirmed:
        raise HTTPException(422, "Подтвердите состав и доступ копии")
    title, folders, articles, placements = copy_plan(db, payload)
    result = insert_copy(db, payload, actor, title, folders, articles, placements)
    db.commit()
    return result


def trash_plan(db: Session, payload: TrashKnowledge) -> tuple[KnowledgeFolder | Article, int, int]:
    folders = active_folders(db)
    folder_ids = {folder.id for folder in folders}
    if payload.target_type == "article":
        article = db.get(Article, payload.target_id)
        placement = db.get(FolderArticle, payload.target_id)
        if article is None or article.owner_course_id is not None or article.deleted_at is not None or placement is None or placement.folder_id not in folder_ids:
            raise HTTPException(404, "Статья не найдена")
        return article, 0, 1
    root = next((folder for folder in folders if folder.id == payload.target_id), None)
    if root is None:
        raise HTTPException(404, "Папка не найдена")
    children: dict[uuid.UUID, list[KnowledgeFolder]] = {}
    for folder in folders:
        if folder.parent_id:
            children.setdefault(folder.parent_id, []).append(folder)
    subtree = {root.id}
    queue = [root.id]
    while queue:
        current = queue.pop(0)
        for child in children.get(current, []):
            if child.id not in subtree:
                subtree.add(child.id)
                queue.append(child.id)
    article_count = len(db.scalars(select(Article.id).join(FolderArticle, FolderArticle.article_id == Article.id)
        .where(FolderArticle.folder_id.in_(subtree), Article.deleted_at.is_(None))).all())
    return root, len(subtree), article_count


@router.post("/admin/knowledge/trash-preview")
def preview_trash(payload: TrashKnowledge, db: Session = Depends(get_db),
                  _actor: Employee = Depends(require_role("admin"))):
    item, folder_count, article_count = trash_plan(db, payload)
    return {"title": item.title, "folder_count": folder_count, "article_count": article_count,
            "message": "Объекты исчезнут из каталога; редакции, назначения и результаты сохранятся"}


@router.post("/admin/knowledge/trash")
def trash_knowledge(payload: TrashKnowledge, db: Session = Depends(get_db),
                    actor: Employee = Depends(require_role("admin"))):
    if not payload.confirmed:
        raise HTTPException(422, "Подтвердите перенос в Корзину")
    item, folder_count, article_count = trash_plan(db, payload)
    item.deleted_at = datetime.now(timezone.utc)
    item.deleted_by = actor.id
    db.commit()
    return {"target_type": payload.target_type, "id": str(item.id),
            "folder_count": folder_count, "article_count": article_count}


@router.get("/admin/knowledge/trash")
def list_trash(db: Session = Depends(get_db), _actor: Employee = Depends(require_role("admin"))):
    folders = db.scalars(select(KnowledgeFolder).where(KnowledgeFolder.deleted_at.is_not(None))
        .order_by(KnowledgeFolder.deleted_at.desc())).all()
    articles = db.scalars(select(Article).where(Article.deleted_at.is_not(None),
        Article.owner_course_id.is_(None)).order_by(Article.deleted_at.desc())).all()
    placements = {row.article_id: row.folder_id for row in db.scalars(select(FolderArticle)).all()}
    return {"folders": [{**folder_data(folder), "deleted_at": folder.deleted_at.isoformat()} for folder in folders],
            "articles": [{**article_data(article, placements.get(article.id)),
                          "deleted_at": article.deleted_at.isoformat()} for article in articles]}


@router.post("/admin/knowledge/restore")
def restore_knowledge(payload: RestoreKnowledge, db: Session = Depends(get_db),
                      _actor: Employee = Depends(require_role("admin"))):
    if not payload.confirmed:
        raise HTTPException(422, "Подтвердите восстановление")
    item = db.get(KnowledgeFolder if payload.target_type == "folder" else Article, payload.target_id)
    if item is None or item.deleted_at is None or (payload.target_type == "article" and item.owner_course_id is not None):
        raise HTTPException(404, "Объект не найден в Корзине")
    placement = db.get(FolderArticle, item.id) if payload.target_type == "article" else None
    original = item.parent_id if payload.target_type == "folder" else placement.folder_id if placement else None
    destination = payload.destination_id if "destination_id" in payload.model_fields_set else original
    if payload.target_type == "article" and destination is None:
        raise HTTPException(422, "Для статьи выберите папку")
    title = (payload.title if payload.title is not None else item.title).strip()
    if not title:
        raise HTTPException(422, "Укажите название")
    ensure_name_available(db, destination, title)
    item.title = title
    item.deleted_at = None
    item.deleted_by = None
    if payload.target_type == "folder":
        validate_folder_destination(item.id, destination, db.scalars(select(KnowledgeFolder)).all())
        item.parent_id = destination
    elif placement:
        placement.folder_id = destination
    db.commit()
    return {"target_type": payload.target_type, "id": str(item.id), "destination_id": str(destination) if destination else None}


def bulk_plan(db: Session, payload: BulkKnowledge) -> dict:
    keys = [(item.target_type, item.target_id) for item in payload.items]
    if len(set(keys)) != len(keys):
        raise HTTPException(422, "Один объект выбран несколько раз")
    folders = active_folders(db)
    folder_map = {folder.id: folder for folder in folders}
    placements = active_placements(db, folders)
    placement_map = {row.article_id: row for row in placements}
    sources: list[KnowledgeFolder | Article] = []
    for item in payload.items:
        if item.target_type == "folder":
            source = folder_map.get(item.target_id)
        else:
            source = db.get(Article, item.target_id)
            if source is not None and (source.owner_course_id is not None or source.deleted_at is not None or item.target_id not in placement_map):
                source = None
        if source is None:
            raise HTTPException(404, "Один из выбранных объектов недоступен")
        sources.append(source)
    selected_folders = {item.target_id for item in payload.items if item.target_type == "folder"}
    if payload.action in ("move", "copy", "trash"):
        for item in payload.items:
            cursor = (folder_map[item.target_id].parent_id if item.target_type == "folder"
                      else placement_map[item.target_id].folder_id)
            visited: set[uuid.UUID] = set()
            while cursor and cursor not in visited:
                if cursor in selected_folders:
                    raise HTTPException(422, "Выберите либо папку, либо её вложенный объект")
                visited.add(cursor)
                cursor = folder_map[cursor].parent_id if cursor in folder_map else None
    result: dict = {"item_count": len(payload.items), "folder_count": 0, "article_count": 0,
                    "gained": [], "lost": [], "affected_article_count": 0}
    if payload.action in ("move", "copy"):
        if payload.destination_id is None and any(item.target_type == "article" for item in payload.items):
            raise HTTPException(422, "Для статей выберите папку назначения")
        if payload.destination_id is not None and payload.destination_id not in folder_map:
            raise HTTPException(404, "Папка назначения не найдена")
        names: set[str] = set()
        for item, source in zip(payload.items, sources):
            title = f"Копия — {source.title}"[:240] if payload.action == "copy" else source.title
            normalized = title.strip().casefold()
            if normalized in names:
                raise HTTPException(409, "У выбранных объектов совпадают имена в папке назначения")
            names.add(normalized)
            if payload.action == "move" and item.target_type == "folder":
                validate_folder_destination(item.target_id, payload.destination_id, folders)
            ensure_name_available(db, payload.destination_id, title,
                item.target_type if payload.action == "move" else None,
                item.target_id if payload.action == "move" else None)
        if payload.action == "copy":
            copies = []
            for item, source in zip(payload.items, sources):
                copy = CopyKnowledge(target_type=item.target_type, target_id=item.target_id,
                    destination_id=payload.destination_id, title=f"Копия — {source.title}"[:240])
                title, copy_folders, copy_articles, copy_placements = copy_plan(db, copy)
                result["folder_count"] += len(copy_folders)
                result["article_count"] += len(copy_articles)
                copies.append((copy, title, copy_folders, copy_articles, copy_placements))
            if result["folder_count"] + result["article_count"] > 2000:
                raise HTTPException(422, "Слишком много объектов для одной операции: максимум 2000")
            result["copies"] = copies
        else:
            changed_folders = {item.target_id: SimpleNamespace(id=item.target_id, parent_id=payload.destination_id)
                               for item in payload.items if item.target_type == "folder"}
            changed_placements = {item.target_id: SimpleNamespace(article_id=item.target_id, folder_id=payload.destination_id)
                                  for item in payload.items if item.target_type == "article"}
            next_folders = [changed_folders.get(row.id, row) for row in folders]
            next_placements = [changed_placements.get(row.article_id, row) for row in placements]
            departments = {row.bitrix_id: row for row in db.scalars(select(Department)).all()}
            grants = db.scalars(select(KnowledgeGrant)).all()
            employees = db.scalars(select(Employee).where(Employee.active.is_(True))).all()
            impacted = affected_article_ids(folders, placements,
                {item.target_id for item in payload.items if item.target_type == "folder"},
                {item.target_id for item in payload.items if item.target_type == "article"})
            affected_before = [row for row in placements if row.article_id in impacted]
            affected_after = [row for row in next_placements if row.article_id in impacted]
            changed_articles: set[uuid.UUID] = set()
            for employee in employees:
                before = visible_article_ids_with_data(employee, folders, affected_before, departments, grants)
                after = visible_article_ids_with_data(employee, next_folders, affected_after, departments, grants)
                gained, lost = after - before, before - after
                changed_articles.update(gained | lost)
                person = {"bitrix_id": employee.bitrix_id,
                          "name": f"{employee.first_name} {employee.last_name}".strip()}
                if gained:
                    result["gained"].append({**person, "article_count": len(gained)})
                if lost:
                    result["lost"].append({**person, "article_count": len(lost)})
            result["affected_article_count"] = len(changed_articles)
            result["folder_count"] = len(changed_folders)
            result["article_count"] = len(changed_placements)
    elif payload.action == "trash":
        for item in payload.items:
            _source, folder_count, article_count = trash_plan(db, TrashKnowledge(
                target_type=item.target_type, target_id=item.target_id))
            result["folder_count"] += folder_count
            result["article_count"] += article_count
    else:
        if not payload.subject_type or not payload.subject_id:
            raise HTTPException(422, "Укажите получателя доступа")
        try:
            subject_id = str(int(payload.subject_id))
        except ValueError as exc:
            raise HTTPException(422, "Некорректный ID получателя") from exc
        if int(subject_id) <= 0:
            raise HTTPException(422, "Некорректный ID получателя")
        if payload.subject_type == "employee":
            if db.scalar(select(Employee.id).where(Employee.bitrix_id == int(subject_id))) is None:
                raise HTTPException(404, "Сотрудник не найден")
        elif db.get(Department, int(subject_id)) is None:
            raise HTTPException(404, "Подразделение не найдено")
        result["subject_id"] = subject_id
        result["folder_count"] = len(selected_folders)
        result["article_count"] = len(payload.items) - len(selected_folders)
    return result


def bulk_preview_data(plan: dict) -> dict:
    return {key: plan[key] for key in ("item_count", "folder_count", "article_count",
        "gained", "lost", "affected_article_count")}


@router.post("/admin/knowledge/bulk-preview")
def preview_bulk(payload: BulkKnowledge, db: Session = Depends(get_db),
                 _actor: Employee = Depends(require_role("admin"))):
    return bulk_preview_data(bulk_plan(db, payload))


@router.post("/admin/knowledge/bulk")
def execute_bulk(payload: BulkKnowledge, db: Session = Depends(get_db),
                 actor: Employee = Depends(require_role("admin"))):
    if not payload.confirmed:
        raise HTTPException(422, "Подтвердите массовое действие")
    plan = bulk_plan(db, payload)
    if payload.action == "move":
        for item in payload.items:
            if item.target_type == "folder":
                db.get(KnowledgeFolder, item.target_id).parent_id = payload.destination_id
            else:
                db.get(FolderArticle, item.target_id).folder_id = payload.destination_id
    elif payload.action == "copy":
        for copy, title, folders, articles, placements in plan["copies"]:
            insert_copy(db, copy, actor, title, folders, articles, placements)
    elif payload.action == "trash":
        now = datetime.now(timezone.utc)
        for item in payload.items:
            row = db.get(KnowledgeFolder if item.target_type == "folder" else Article, item.target_id)
            row.deleted_at = now
            row.deleted_by = actor.id
    else:
        for item in payload.items:
            existing = db.scalar(select(KnowledgeGrant.id).where(KnowledgeGrant.target_type == item.target_type,
                KnowledgeGrant.target_id == item.target_id, KnowledgeGrant.subject_type == payload.subject_type,
                KnowledgeGrant.subject_id == plan["subject_id"]))
            if existing is None:
                db.add(KnowledgeGrant(target_type=item.target_type, target_id=item.target_id,
                    subject_type=payload.subject_type, subject_id=plan["subject_id"], granted_by=actor.id))
    db.commit()
    return bulk_preview_data(plan)


def article_data(article: Article, folder_id: uuid.UUID | None = None,
                 revision_count: int | None = None, include_body: bool = True, include_video: bool = True) -> dict:
    result = {"id": str(article.id), "folder_id": str(folder_id) if folder_id else None,
            "title": article.title, "summary": article.summary,
            "is_video": article.is_video,
            "video_asset_ids": [str(node.get("attrs", {}).get("assetId")) for node in article.body.get("content", [])
                if isinstance(node, dict) and node.get("type") == "mediaEmbed" and node.get("attrs", {}).get("assetId")] if article.is_video and include_video else [],
            "workflow_status": article.workflow_status,
            "row_version": article.row_version, "updated_at": article.updated_at.isoformat(),
            "revision_count": revision_count}
    if include_body:
        result["body"] = article.body
    return result


def article_revision_counts(db: Session, article_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not article_ids:
        return {}
    return {article_id: count for article_id, count in db.execute(
        select(ArticleRevision.article_id, func.count(ArticleRevision.id))
        .where(ArticleRevision.article_id == any_(article_ids))
        .group_by(ArticleRevision.article_id)).all()}


def visible_article_ids(db: Session, employee: Employee, folders: list[KnowledgeFolder], placements: list[FolderArticle]) -> set[uuid.UUID]:
    active = {folder.id for folder in active_folders(db)}
    if employee.effective_role not in ("admin", "developer"):
        active &= employee_visible_folder_ids(folders)
    folders = [folder for folder in folders if folder.id in active]
    article_query = select(Article.id).where(Article.deleted_at.is_(None))
    if employee.effective_role not in ("admin", "developer"):
        article_query = article_query.where(Article.workflow_status == "active")
    allowed_articles = set(db.scalars(article_query).all())
    placements = [placement for placement in placements if placement.folder_id in active and placement.article_id in allowed_articles]
    departments = {row.bitrix_id: row for row in db.scalars(select(Department)).all()}
    grants = db.scalars(select(KnowledgeGrant)).all()
    return visible_article_ids_with_data(employee, folders, placements, departments, grants)


def granted_folder_ids(db: Session, employee: Employee, folders: list[KnowledgeFolder]) -> set[uuid.UUID]:
    # Reuse the same department inheritance rules without treating article-only
    # grants as permission to read an entire folder.
    active = {folder.id for folder in active_folders(db)}
    if employee.effective_role not in ("admin", "developer"):
        active &= employee_visible_folder_ids(folders)
    folders = [folder for folder in folders if folder.id in active]
    departments = {row.bitrix_id: row for row in db.scalars(select(Department)).all()}
    grants = db.scalars(select(KnowledgeGrant).where(KnowledgeGrant.target_type == "folder")).all()
    probes = [SimpleNamespace(article_id=folder.id, folder_id=folder.id) for folder in folders]
    return visible_article_ids_with_data(employee, folders, probes, departments, grants)


def employee_visible_folder_ids(folders: list[KnowledgeFolder]) -> set[uuid.UUID]:
    by_id = {folder.id: folder for folder in folders}
    visible: set[uuid.UUID] = set()
    for folder in folders:
        cursor = folder
        seen: set[uuid.UUID] = set()
        while cursor and cursor.id not in seen and cursor.workflow_status == "active":
            seen.add(cursor.id)
            cursor = by_id.get(cursor.parent_id) if cursor.parent_id else None
        if cursor is None:
            visible.add(folder.id)
    return visible


def subtree_folder_ids(folders: list[KnowledgeFolder], root_id: uuid.UUID) -> set[uuid.UUID]:
    """Include a selected folder and its descendants for the video library."""
    by_id = {folder.id: folder for folder in folders}
    if root_id not in by_id:
        return set()
    descendants = {root_id}
    for folder in folders:
        cursor = folder
        visited: set[uuid.UUID] = set()
        while cursor and cursor.id not in visited:
            if cursor.id == root_id:
                descendants.add(folder.id)
                break
            visited.add(cursor.id)
            cursor = by_id.get(cursor.parent_id)
    return descendants


def visible_article_ids_with_data(employee: Employee, folders: list[KnowledgeFolder], placements: list[FolderArticle],
                                  departments: dict[int, Department], all_grants: list[KnowledgeGrant]) -> set[uuid.UUID]:
    if employee.effective_role in ("admin", "developer"):
        return {placement.article_id for placement in placements}
    ancestors: set[int] = set()
    for department_id in employee.department_ids:
        cursor = department_id
        visited: set[int] = set()
        while cursor and cursor not in visited:
            ancestors.add(cursor)
            visited.add(cursor)
            node = departments.get(cursor)
            cursor = node.parent_id if node else None
    direct_department_ids = {str(value) for value in employee.department_ids}
    ancestor_ids = {str(value) for value in ancestors}
    headed_ids = {str(row.bitrix_id) for row in departments.values() if row.head_bitrix_id == employee.bitrix_id}
    grants = [grant for grant in all_grants
              if (grant.subject_type == "employee" and grant.subject_id == str(employee.bitrix_id))
              or (grant.subject_type == "department" and grant.subject_id in direct_department_ids)
              or (grant.subject_type == "subdepartment" and grant.subject_id in ancestor_ids)
              or (grant.subject_type == "department_head" and grant.subject_id in headed_ids)]
    folder_map = {folder.id: folder for folder in folders}
    granted_folders = {grant.target_id for grant in grants if grant.target_type == "folder"}
    direct_articles = {grant.target_id for grant in grants if grant.target_type == "article"}
    placed_article_ids = {placement.article_id for placement in placements}
    result = direct_articles & placed_article_ids
    for placement in placements:
        cursor = placement.folder_id
        visited: set[uuid.UUID] = set()
        while cursor and cursor not in visited:
            if cursor in granted_folders:
                result.add(placement.article_id)
                break
            visited.add(cursor)
            folder = folder_map.get(cursor)
            cursor = folder.parent_id if folder else None
    return result


def affected_article_ids(folders: list[KnowledgeFolder], placements: list[FolderArticle],
                         folder_roots: set[uuid.UUID], article_ids: set[uuid.UUID]) -> set[uuid.UUID]:
    """Limit access previews to objects whose effective path can change."""
    affected_folders = set(folder_roots)
    if affected_folders:
        parents = {folder.id: folder.parent_id for folder in folders}
        for folder in folders:
            cursor = folder.parent_id
            visited: set[uuid.UUID] = set()
            while cursor and cursor not in affected_folders and cursor not in visited:
                visited.add(cursor)
                cursor = parents.get(cursor)
            if cursor in affected_folders:
                affected_folders.add(folder.id)
    return article_ids | {row.article_id for row in placements if row.folder_id in affected_folders}


def validate_folder_destination(folder_id: uuid.UUID, parent_id: uuid.UUID | None,
                                folders: list[KnowledgeFolder]) -> None:
    if parent_id == folder_id:
        raise HTTPException(422, "Folder cannot contain itself")
    parents = {row.id: row.parent_id for row in folders}
    if parent_id is not None and parent_id not in parents:
        raise HTTPException(404)
    cursor = parent_id
    visited: set[uuid.UUID] = set()
    while cursor is not None:
        if cursor == folder_id or cursor in visited:
            raise HTTPException(422, "Folder cycle")
        visited.add(cursor)
        cursor = parents.get(cursor)


@router.post("/admin/knowledge/move-preview")
def preview_move(payload: PreviewMove, db: Session = Depends(get_db),
                 _actor: Employee = Depends(require_role("admin"))):
    folders = active_folders(db)
    placements = active_placements(db, folders)
    next_folders = list(folders)
    next_placements = list(placements)
    if payload.target_type == "folder":
        folder = next((row for row in folders if row.id == payload.target_id), None)
        if folder is None:
            raise HTTPException(404)
        validate_folder_destination(folder.id, payload.destination_id, folders)
        title = (payload.title if payload.title is not None else folder.title).strip()
        if not title:
            raise HTTPException(422, "Введите название объекта")
        ensure_name_available(db, payload.destination_id, title, "folder", folder.id)
        changed = SimpleNamespace(id=folder.id, parent_id=payload.destination_id)
        next_folders = [changed if row.id == folder.id else row for row in folders]
    else:
        if payload.destination_id is None or not any(row.id == payload.destination_id for row in folders):
            raise HTTPException(404)
        article = db.get(Article, payload.target_id)
        placement = next((row for row in placements if row.article_id == payload.target_id), None)
        if article is None or article.owner_course_id is not None or article.deleted_at is not None or placement is None:
            raise HTTPException(404)
        title = (payload.title if payload.title is not None else article.title).strip()
        if not title:
            raise HTTPException(422, "Введите название объекта")
        ensure_name_available(db, payload.destination_id, title, "article", article.id)
        changed = SimpleNamespace(article_id=placement.article_id, folder_id=payload.destination_id)
        next_placements = [changed if row.article_id == placement.article_id else row for row in placements]
    departments = {row.bitrix_id: row for row in db.scalars(select(Department)).all()}
    grants = db.scalars(select(KnowledgeGrant)).all()
    employees = db.scalars(select(Employee).where(Employee.active.is_(True)).order_by(
        Employee.last_name, Employee.first_name)).all()
    gained, lost = [], []
    impacted = affected_article_ids(folders, placements,
        {payload.target_id} if payload.target_type == "folder" else set(),
        {payload.target_id} if payload.target_type == "article" else set())
    affected_before = [row for row in placements if row.article_id in impacted]
    affected_after = [row for row in next_placements if row.article_id in impacted]
    changed_articles: set[uuid.UUID] = set()
    for employee in employees:
        before = visible_article_ids_with_data(employee, folders, affected_before, departments, grants)
        after = visible_article_ids_with_data(employee, next_folders, affected_after, departments, grants)
        newly_visible = after - before
        no_longer_visible = before - after
        changed_articles.update(newly_visible | no_longer_visible)
        person = {"bitrix_id": employee.bitrix_id,
                  "name": f"{employee.first_name} {employee.last_name}".strip()}
        if newly_visible:
            gained.append({**person, "article_count": len(newly_visible)})
        if no_longer_visible:
            lost.append({**person, "article_count": len(no_longer_visible)})
    return {"gained": gained, "lost": lost, "affected_article_count": len(changed_articles)}


@router.get("/knowledge")
def list_knowledge(limit: int | None = Query(default=None, ge=0, le=100), offset: int = Query(default=0, ge=0),
                   folder_id: uuid.UUID | None = None, search: str = Query(default="", max_length=240), videos_only: bool = False,
                   db: Session = Depends(get_db), employee: Employee = Depends(current_employee)):
    from app.onboarding_access import active_article_id
    tutorial_article_id = active_article_id(db, employee)
    folders = sorted(active_folders(db), key=lambda folder: (str(folder.parent_id or ''), folder.sort_order, folder.title))
    if employee.effective_role not in ("admin", "developer"):
        visible_ids = employee_visible_folder_ids(folders)
        folders = [folder for folder in folders if folder.id in visible_ids]
    active_folder_ids = {folder.id for folder in folders}
    folder_map = {folder.id: folder for folder in folders}
    visible_folders: set[uuid.UUID] = set()
    article_query = select(Article, FolderArticle.folder_id).join(
        FolderArticle, FolderArticle.article_id == Article.id).where(
        Article.deleted_at.is_(None), FolderArticle.folder_id.in_(active_folder_ids))
    if employee.effective_role not in ("admin", "developer"):
        departments = {row.bitrix_id: row for row in db.scalars(select(Department)).all()}
        ancestors: set[int] = set()
        for department_id in employee.department_ids:
            cursor = department_id
            while cursor and cursor not in ancestors:
                ancestors.add(cursor)
                cursor = departments[cursor].parent_id if cursor in departments else None
        subjects = [and_(KnowledgeGrant.subject_type == "employee",
                         KnowledgeGrant.subject_id == str(employee.bitrix_id))]
        if employee.department_ids:
            subjects.append(and_(KnowledgeGrant.subject_type == "department",
                                 KnowledgeGrant.subject_id.in_([str(value) for value in employee.department_ids])))
        if ancestors:
            subjects.append(and_(KnowledgeGrant.subject_type == "subdepartment",
                                 KnowledgeGrant.subject_id.in_([str(value) for value in ancestors])))
        headed_ids = [str(row.bitrix_id) for row in departments.values() if row.head_bitrix_id == employee.bitrix_id]
        if headed_ids:
            subjects.append(and_(KnowledgeGrant.subject_type == "department_head",
                                 KnowledgeGrant.subject_id.in_(headed_ids)))
        matched_grants = or_(*subjects)
        folder_grants = set(db.scalars(select(KnowledgeGrant.target_id).where(
            KnowledgeGrant.target_type == "folder", matched_grants)).all())
        granted_folders: set[uuid.UUID] = set()
        for folder in folders:
            cursor = folder.id
            while cursor:
                if cursor in folder_grants:
                    granted_folders.add(folder.id)
                    break
                parent = folder_map.get(cursor)
                cursor = parent.parent_id if parent else None
        direct_articles = select(KnowledgeGrant.target_id).where(
            KnowledgeGrant.target_type == "article", matched_grants)
        article_query = article_query.where(Article.workflow_status == "active",
            or_(FolderArticle.folder_id.in_(granted_folders), Article.id.in_(direct_articles),
                Article.id == tutorial_article_id if tutorial_article_id else False))
        direct_folders = db.scalars(select(FolderArticle.folder_id).join(
            Article, Article.id == FolderArticle.article_id).where(
            FolderArticle.folder_id.in_(active_folder_ids), Article.deleted_at.is_(None),
            Article.workflow_status == "active", Article.id.in_(direct_articles))).all()
        folder_seeds = granted_folders | set(direct_folders)
        if tutorial_article_id:
            tutorial_folder_id = db.scalar(select(FolderArticle.folder_id).where(
                FolderArticle.article_id == tutorial_article_id))
            if tutorial_folder_id:
                folder_seeds.add(tutorial_folder_id)
    else:
        folder_seeds = active_folder_ids
    for seed in folder_seeds:
        cursor = seed
        while cursor and cursor not in visible_folders:
            visible_folders.add(cursor)
            folder = folder_map.get(cursor)
            cursor = folder.parent_id if folder else None
    if folder_id is not None:
        scoped_folder_ids = subtree_folder_ids(folders, folder_id) if videos_only else {folder_id}
        article_query = article_query.where(FolderArticle.folder_id.in_(scoped_folder_ids))
    if videos_only:
        article_query = article_query.where(Article.is_video.is_(True))
    if search.strip():
        term = search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        article_query = article_query.where((Article.title + " " + Article.summary).ilike(f"%{term}%", escape="\\"))
    article_query = article_query.order_by(Article.title, Article.id)
    if limit is not None:
        fields = [Article.id, Article.title, Article.summary, Article.is_video,
                  Article.workflow_status, Article.row_version, Article.updated_at]
        if videos_only:
            fields.append(Article.body)
        article_query = article_query.options(load_only(*fields)).offset(offset).limit(limit + 1)
    rows = db.execute(article_query).all() if active_folder_ids else []
    has_more = limit is not None and len(rows) > limit
    if limit is not None:
        rows = rows[:limit]
    revision_counts = article_revision_counts(db, [article.id for article, _folder_id in rows])
    return {"folders": [folder_data(folder) for folder in folders if folder.id in visible_folders],
            "articles": [article_data(article, placed_folder_id, revision_counts.get(article.id, 0),
                                      include_body=limit is None, include_video=limit is None or videos_only) for article, placed_folder_id in rows], "has_more": has_more}


@router.get("/admin/knowledge")
def list_knowledge_admin(limit: int | None = Query(default=None, ge=0, le=100), offset: int = Query(default=0, ge=0),
                         folder_id: uuid.UUID | None = None, search: str = Query(default="", max_length=240), videos_only: bool = False,
                         db: Session = Depends(get_db), _actor: Employee = Depends(require_role("teacher"))):
    folders = sorted(active_folders(db), key=lambda folder: (str(folder.parent_id or ''), folder.sort_order, folder.title))
    active_folder_ids = {folder.id for folder in folders}
    article_query = select(Article, FolderArticle.folder_id).join(
        FolderArticle, FolderArticle.article_id == Article.id).where(
        Article.owner_course_id.is_(None), Article.deleted_at.is_(None),
        FolderArticle.folder_id.in_(active_folder_ids))
    if folder_id is not None:
        scoped_folder_ids = subtree_folder_ids(folders, folder_id) if videos_only else {folder_id}
        article_query = article_query.where(FolderArticle.folder_id.in_(scoped_folder_ids))
    if videos_only:
        article_query = article_query.where(Article.is_video.is_(True))
    if search.strip():
        term = search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        article_query = article_query.where((Article.title + " " + Article.summary).ilike(f"%{term}%", escape="\\"))
    article_query = article_query.order_by(Article.title, Article.id)
    if limit is not None:
        fields = [Article.id, Article.title, Article.summary, Article.is_video,
                  Article.workflow_status, Article.row_version, Article.updated_at]
        if videos_only:
            fields.append(Article.body)
        article_query = article_query.options(load_only(*fields)).offset(offset).limit(limit + 1)
    rows = db.execute(article_query).all() if active_folder_ids else []
    has_more = limit is not None and len(rows) > limit
    if limit is not None:
        rows = rows[:limit]
    revision_counts = article_revision_counts(db, [article.id for article, _folder_id in rows])
    return {"folders": [folder_data(folder) for folder in folders],
            "articles": [article_data(article, placed_folder_id, revision_counts.get(article.id, 0),
                                      include_body=limit is None, include_video=limit is None or videos_only) for article, placed_folder_id in rows], "has_more": has_more}


@router.get("/knowledge/articles/{article_id}")
def read_article(article_id: uuid.UUID, db: Session = Depends(get_db), employee: Employee = Depends(current_employee)):
    from app.onboarding_access import active_article_id
    folders = db.scalars(select(KnowledgeFolder)).all()
    placements = db.scalars(select(FolderArticle)).all()
    if article_id not in visible_article_ids(db, employee, folders, placements) and article_id != active_article_id(db, employee):
        raise HTTPException(404)
    article = db.get(Article, article_id)
    if article is None:
        raise HTTPException(404)
    placement = next((row for row in placements if row.article_id == article_id), None)
    revisions = db.scalars(select(ArticleRevision).where(ArticleRevision.article_id == article_id,
        ArticleRevision.deleted_at.is_(None)).order_by(ArticleRevision.revision_no.desc())).all()
    return {**article_data(article, placement.folder_id if placement else None),
            "revisions": [{"id": str(row.id), "number": row.revision_no, "date": row.revision_date.isoformat(),
                           "description": row.description} for row in revisions]}


@router.get("/knowledge/revisions/{revision_id}")
def read_revision(revision_id: uuid.UUID, db: Session = Depends(get_db), employee: Employee = Depends(current_employee)):
    revision = db.get(ArticleRevision, revision_id)
    if revision is None or revision.deleted_at is not None:
        raise HTTPException(404)
    folders = db.scalars(select(KnowledgeFolder)).all()
    placements = db.scalars(select(FolderArticle)).all()
    if revision.article_id not in visible_article_ids(db, employee, folders, placements):
        raise HTTPException(404)
    return {"id": str(revision.id), "article_id": str(revision.article_id),
            "number": revision.revision_no, "date": revision.revision_date.isoformat(),
            "description": revision.description, "body": revision.body_snapshot}


@router.get("/admin/knowledge/revisions/{revision_id}")
def read_revision_admin(revision_id: uuid.UUID, db: Session = Depends(get_db),
                        _actor: Employee = Depends(require_role("teacher"))):
    revision = db.get(ArticleRevision, revision_id)
    if revision is None:
        raise HTTPException(404)
    article = db.get(Article, revision.article_id)
    if article is None or article.owner_course_id is not None:
        raise HTTPException(404)
    return {"id": str(revision.id), "article_id": str(revision.article_id),
            "number": revision.revision_no, "date": revision.revision_date.isoformat(),
            "description": revision.description, "body": revision.body_snapshot}


@router.post("/admin/knowledge/folders", status_code=201)
def create_folder(payload: NewFolder, db: Session = Depends(get_db), _actor: Employee = Depends(require_role("admin"))):
    title = payload.title.strip()
    if not title:
        raise HTTPException(422, "Title is required")
    if payload.parent_id:
        require_active_folder(db, payload.parent_id)
    ensure_name_available(db, payload.parent_id, title)
    next_order = (db.scalar(select(func.max(KnowledgeFolder.sort_order)).where(KnowledgeFolder.parent_id == payload.parent_id)) or 0) + 1
    folder = KnowledgeFolder(parent_id=payload.parent_id, title=title, description=payload.description, sort_order=next_order)
    db.add(folder)
    db.commit()
    return folder_data(folder)


@router.put("/admin/knowledge/{target_type}/{target_id}/workflow-status")
def set_workflow_status(target_type: str, target_id: uuid.UUID, payload: WorkflowStatusChange,
                        db: Session = Depends(get_db), _actor: Employee = Depends(require_role("admin"))):
    if payload.status not in WORKFLOW_STATUSES:
        raise HTTPException(422, "Неизвестный статус")
    if target_type == "folder":
        row = require_active_folder(db, target_id)
    elif target_type == "article":
        row, _placement = require_active_article(db, target_id)
    else:
        raise HTTPException(404)
    row.workflow_status = payload.status
    db.commit()
    return {"id": str(row.id), "workflow_status": row.workflow_status}


@router.put("/admin/knowledge/folders/{folder_id}/cover")
def set_folder_cover(folder_id: uuid.UUID, payload: FolderCover, db: Session = Depends(get_db),
                     _actor: Employee = Depends(require_role("admin"))):
    folder = db.scalar(select(KnowledgeFolder).where(KnowledgeFolder.id == folder_id).with_for_update())
    if folder is None or folder.id not in {row.id for row in active_folders(db)}:
        raise HTTPException(404)
    if payload.asset_id is not None:
        asset = db.get(MediaAsset, payload.asset_id)
        if asset is None or asset.kind != "image" or asset.source_type != "upload":
            raise HTTPException(422, "Choose an uploaded image")
    folder.cover_asset_id = payload.asset_id
    db.commit()
    return folder_data(folder)


@router.post("/admin/knowledge/articles", status_code=201)
def create_article(payload: NewArticle, db: Session = Depends(get_db), actor: Employee = Depends(require_role("editor"))):
    require_active_folder(db, payload.folder_id)
    title = payload.title.strip()
    if not title:
        raise HTTPException(422, "Title is required")
    ensure_name_available(db, payload.folder_id, title)
    article = Article(title=title, summary=payload.summary, is_video=payload.is_video, body={"type": "doc", "content": [{"type": "paragraph"}]}, created_by=actor.id)
    db.add(article)
    db.flush()
    db.add(FolderArticle(article_id=article.id, folder_id=payload.folder_id))
    db.commit()
    return article_data(article, payload.folder_id)


@router.put("/admin/knowledge/articles/{article_id}/folder")
def move_article(article_id: uuid.UUID, payload: MoveArticle, db: Session = Depends(get_db),
                 _actor: Employee = Depends(require_role("admin"))):
    if not payload.confirmed:
        raise HTTPException(422, "Confirm access change")
    article, _original_placement = require_active_article(db, article_id)
    require_active_folder(db, payload.folder_id)
    placement = db.scalar(select(FolderArticle).where(FolderArticle.article_id == article_id).with_for_update())
    if placement is None:
        raise HTTPException(404)
    title = (payload.title if payload.title is not None else article.title).strip()
    if not title:
        raise HTTPException(422, "Введите название объекта")
    ensure_name_available(db, payload.folder_id, title, "article", article_id)
    placement.folder_id = payload.folder_id
    if title != article.title:
        article.title = title
        article.row_version += 1
        article.updated_at = datetime.now(timezone.utc)
    db.commit()
    return article_data(article, payload.folder_id)


@router.put("/admin/knowledge/folders/order")
def reorder_folders(payload: FolderOrder, db: Session = Depends(get_db),
                    _actor: Employee = Depends(require_role("admin"))):
    if payload.parent_id:
        require_active_folder(db, payload.parent_id)
    siblings = [folder for folder in active_folders(db) if folder.parent_id == payload.parent_id]
    if len(payload.folder_ids) != len(siblings) or set(payload.folder_ids) != {folder.id for folder in siblings}:
        raise HTTPException(422, "Укажите все папки текущего расположения без повторов")
    by_id = {folder.id: folder for folder in siblings}
    for position, folder_id in enumerate(payload.folder_ids, start=1):
        by_id[folder_id].sort_order = position
    db.commit()
    return {"folders": [folder_data(by_id[folder_id]) for folder_id in payload.folder_ids]}


@router.put("/admin/knowledge/folders/{folder_id}/parent")
def move_folder(folder_id: uuid.UUID, payload: MoveFolder, db: Session = Depends(get_db),
                _actor: Employee = Depends(require_role("admin"))):
    if not payload.confirmed:
        raise HTTPException(422, "Confirm access change")
    folder = db.scalar(select(KnowledgeFolder).where(KnowledgeFolder.id == folder_id).with_for_update())
    if folder is None or folder.id not in {row.id for row in active_folders(db)}:
        raise HTTPException(404)
    validate_folder_destination(folder_id, payload.parent_id, active_folders(db))
    title = (payload.title if payload.title is not None else folder.title).strip()
    if not title:
        raise HTTPException(422, "Введите название объекта")
    ensure_name_available(db, payload.parent_id, title, "folder", folder_id)
    if folder.parent_id != payload.parent_id:
        folder.sort_order = (db.scalar(select(func.max(KnowledgeFolder.sort_order)).where(KnowledgeFolder.parent_id == payload.parent_id)) or 0) + 1
    folder.parent_id = payload.parent_id
    folder.title = title
    db.commit()
    return folder_data(folder)


@router.put("/admin/knowledge/articles/{article_id}")
def update_article(article_id: uuid.UUID, payload: EditArticle, db: Session = Depends(get_db), _actor: Employee = Depends(require_role("editor"))):
    title = payload.title.strip()
    if not title or payload.body.get("type") != "doc":
        raise HTTPException(422, "Invalid article")
    article = db.scalar(select(Article).where(Article.id == article_id, Article.owner_course_id.is_(None)).with_for_update())
    if article is None or article.deleted_at is not None:
        raise HTTPException(404)
    if article.row_version != payload.row_version:
        raise HTTPException(409, "Article changed; reload before saving")
    placement = db.get(FolderArticle, article_id)
    if placement is None:
        raise HTTPException(404)
    require_active_folder(db, placement.folder_id)
    ensure_name_available(db, placement.folder_id, title, "article", article_id)
    article.title = title
    article.summary = payload.summary
    article.is_video = payload.is_video
    article.body = payload.body
    article.row_version += 1
    article.updated_at = datetime.now(timezone.utc)
    db.commit()
    return article_data(article, placement.folder_id)


@router.get("/admin/knowledge/articles/{article_id}/revisions")
def list_revisions(article_id: uuid.UUID, db: Session = Depends(get_db), _actor: Employee = Depends(require_role("teacher"))):
    article = db.get(Article, article_id)
    if article is None or article.owner_course_id is not None or article.deleted_at is not None:
        raise HTTPException(404)
    placement = db.get(FolderArticle, article_id)
    if placement:
        require_active_folder(db, placement.folder_id)
    rows = db.scalars(select(ArticleRevision).where(ArticleRevision.article_id == article_id)
        .order_by(ArticleRevision.revision_no.desc())).all()
    tests = {row.article_revision_id: row.id for row in db.scalars(select(TestDefinition).where(
        TestDefinition.article_revision_id.in_([revision.id for revision in rows]))).all()} if rows else {}
    return [{"id": str(row.id), "number": row.revision_no, "date": row.revision_date.isoformat(),
             "title": row.title or f"Редакция №{row.revision_no}",
             "description": row.description, "published_at": row.published_at.isoformat(),
             "deleted_at": row.deleted_at.isoformat() if row.deleted_at else None,
             "delete_reason": row.delete_reason,
             "completion_mode": "full_test" if row.id in tests else "acknowledge",
             "test_id": str(tests[row.id]) if row.id in tests else None} for row in rows]


@router.get("/admin/revisions/assignable")
def assignable_revisions(db: Session = Depends(get_db), _actor: Employee = Depends(require_role("teacher"))):
    rows = db.execute(select(ArticleRevision, Article).join(Article, Article.id == ArticleRevision.article_id)
        .where(Article.owner_course_id.is_(None), Article.deleted_at.is_(None), ArticleRevision.deleted_at.is_(None))
        .order_by(ArticleRevision.published_at.desc())).all()
    active_article_ids = {row.article_id for row in active_placements(db, active_folders(db))}
    return [{"id": str(revision.id), "article_title": article.title,
             "number": revision.revision_no, "date": revision.revision_date.isoformat()}
            for revision, article in rows if article.id in active_article_ids]


@router.post("/admin/knowledge/articles/{article_id}/revisions", status_code=201)
def publish_revision(article_id: uuid.UUID, payload: PublishRevision, db: Session = Depends(get_db), actor: Employee = Depends(require_role("editor"))):
    article = db.scalar(select(Article).where(Article.id == article_id, Article.owner_course_id.is_(None)).with_for_update())
    if article is None or article.deleted_at is not None:
        raise HTTPException(404)
    placement = db.get(FolderArticle, article_id)
    if placement:
        require_active_folder(db, placement.folder_id)
    if article.row_version != payload.row_version:
        raise HTTPException(409, "Article changed; reload before publishing")
    description = payload.description.strip()
    if not description:
        raise HTTPException(422, "Description is required")
    if db.scalar(select(ArticleRevision.id).where(ArticleRevision.article_id == article_id,
                                                   ArticleRevision.revision_date == payload.revision_date)):
        raise HTTPException(409, "Revision date already exists")
    try:
        snapshot = snapshot_google_nodes(article.body)
    except GoogleReadError as exc:
        raise HTTPException(409, "Google document snapshot is unavailable") from exc
    if payload.copy_test_id and payload.draft_test_id:
        raise HTTPException(422, "Choose one test source")
    source_test = db.get(TestDefinition, payload.copy_test_id) if payload.copy_test_id else None
    draft_test = db.scalar(select(TestDefinition).where(TestDefinition.id == payload.draft_test_id).with_for_update()) if payload.draft_test_id else None
    if payload.draft_test_id and (payload.completion_mode != "full_test" or draft_test is None
            or draft_test.draft_article_id != article_id or draft_test.created_by != actor.id
            or draft_test.article_revision_id is not None or draft_test.owner_course_id is not None):
        raise HTTPException(422, "Draft test is unavailable")
    if payload.copy_test_id and (payload.completion_mode != "full_test" or source_test is None):
        raise HTTPException(422, "Choose an existing test to copy")
    if source_test:
        source_revision = db.get(ArticleRevision, source_test.article_revision_id) if source_test.article_revision_id else None
        source_course = db.get(Course, source_test.owner_course_id) if source_test.owner_course_id else None
        source_article = db.get(Article, source_revision.article_id) if source_revision else None
        if not source_course and (not source_revision or source_revision.deleted_at is not None
                or not source_article or source_article.deleted_at is not None):
            raise HTTPException(422, "Source test is unavailable")
    last = db.scalar(select(ArticleRevision.revision_no).where(ArticleRevision.article_id == article_id)
        .order_by(ArticleRevision.revision_no.desc()).limit(1)) or 0
    revision = ArticleRevision(article_id=article_id, revision_no=last + 1,
        revision_date=payload.revision_date, title=payload.title.strip() if payload.title and payload.title.strip() else None,
        description=description,
        body_snapshot=snapshot, published_at=datetime.now(timezone.utc))
    db.add(revision)
    db.flush()
    test = None
    if payload.completion_mode == "full_test":
        test = draft_test or (clone_test_content(db, source_test, actor, article_revision_id=revision.id) if source_test else TestDefinition(
            article_revision_id=revision.id, title=f"Тест редакции № {revision.revision_no}: {article.title}",
            reward_points=1, created_by=actor.id))
        if draft_test:
            test.draft_article_id = None
            test.article_revision_id = revision.id
        db.add(test)
    db.commit()
    return {"id": str(revision.id), "number": revision.revision_no, "title": revision.title or f"Редакция №{revision.revision_no}",
            "date": revision.revision_date.isoformat(), "description": revision.description,
            "completion_mode": payload.completion_mode, "test_id": str(test.id) if test else None}


@router.post("/admin/knowledge/articles/{article_id}/revisions/{revision_id}/withdraw")
def withdraw_revision(article_id: uuid.UUID, revision_id: uuid.UUID, payload: WithdrawRevision,
                      db: Session = Depends(get_db), actor: Employee = Depends(require_role("admin"))):
    if not payload.confirmed:
        raise HTTPException(422, "Confirm revision withdrawal")
    reason = payload.reason.strip()
    if not reason:
        raise HTTPException(422, "Reason is required")
    revision = db.scalar(select(ArticleRevision).where(ArticleRevision.id == revision_id,
        ArticleRevision.article_id == article_id).with_for_update())
    if revision is None:
        raise HTTPException(404)
    if revision.deleted_at is not None:
        raise HTTPException(409, "Revision already withdrawn")
    revision.deleted_at = datetime.now(timezone.utc)
    revision.deleted_by = actor.id
    revision.delete_reason = reason
    db.commit()
    return {"id": str(revision.id), "deleted_at": revision.deleted_at.isoformat(),
            "delete_reason": revision.delete_reason}


@router.post("/admin/knowledge/grants", status_code=201)
def add_grant(payload: AccessGrant, db: Session = Depends(get_db), actor: Employee = Depends(require_role("admin"))):
    if payload.target_type == "folder":
        require_active_folder(db, payload.target_id)
    else:
        require_active_article(db, payload.target_id)
    try:
        bitrix_id = int(payload.subject_id)
    except ValueError as exc:
        raise HTTPException(422, "Invalid Bitrix ID") from exc
    if bitrix_id <= 0:
        raise HTTPException(422, "Invalid Bitrix ID")
    if payload.subject_type == "employee":
        if db.scalar(select(Employee.id).where(Employee.bitrix_id == bitrix_id)) is None:
            raise HTTPException(404)
    elif db.get(Department, bitrix_id) is None:
        raise HTTPException(404, "Department is not synchronized")
    existing = db.scalar(select(KnowledgeGrant).where(KnowledgeGrant.target_type == payload.target_type,
        KnowledgeGrant.target_id == payload.target_id, KnowledgeGrant.subject_type == payload.subject_type,
        KnowledgeGrant.subject_id == payload.subject_id))
    if existing:
        return {"id": str(existing.id)}
    grant = KnowledgeGrant(target_type=payload.target_type, target_id=payload.target_id,
        subject_type=payload.subject_type, subject_id=payload.subject_id, granted_by=actor.id)
    db.add(grant)
    db.commit()
    return {"id": str(grant.id)}


@router.get("/admin/knowledge/grants")
def list_grants(target_type: str, target_id: uuid.UUID, db: Session = Depends(get_db),
                _actor: Employee = Depends(require_role("admin"))):
    if target_type not in ("folder", "article"):
        raise HTTPException(422, "Invalid target type")
    if target_type == "folder":
        require_active_folder(db, target_id)
    else:
        require_active_article(db, target_id)
    grants = db.scalars(select(KnowledgeGrant).where(KnowledgeGrant.target_type == target_type,
        KnowledgeGrant.target_id == target_id).order_by(KnowledgeGrant.subject_type, KnowledgeGrant.subject_id)).all()
    return [{"id": str(grant.id), "subject_type": grant.subject_type,
             "subject_id": grant.subject_id} for grant in grants]


@router.delete("/admin/knowledge/grants/{grant_id}")
def remove_grant(grant_id: uuid.UUID, db: Session = Depends(get_db),
                 _actor: Employee = Depends(require_role("admin"))):
    grant = db.get(KnowledgeGrant, grant_id)
    if grant is None:
        raise HTTPException(404)
    db.delete(grant)
    db.commit()
    return {"id": str(grant_id)}

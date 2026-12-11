import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.db import SessionLocal
from app.main import app
from app.models import Article, ArticleRevision, BrowserSession, Employee, FolderArticle, KnowledgeFolder, KnowledgeGrant


def test_copy_folder_keeps_content_and_media_references_without_history_or_grants():
    assert SessionLocal is not None
    marker = uuid.uuid4().hex[:10]
    token = f"knowledge-copy-{marker}"
    with SessionLocal() as db:
        admin = Employee(bitrix_id=1_900_000_000 + int(marker[:5], 16), first_name="Copy", last_name="Admin", local_role="admin")
        db.add(admin)
        db.flush()
        admin_id = admin.id
        db.add(BrowserSession(token_hash=hashlib.sha256(token.encode()).hexdigest(), employee_id=admin_id,
                              expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.commit()
    client = TestClient(app)
    headers = {"Cookie": f"rtm_next_session={token}"}
    folder_ids: list[uuid.UUID] = []
    article_ids: list[uuid.UUID] = []
    try:
        def folder(title: str, parent: str | None = None) -> str:
            response = client.post("/admin/knowledge/folders", headers=headers,
                                   json={"title": title, "parent_id": parent})
            assert response.status_code == 201, response.text
            folder_ids.append(uuid.UUID(response.json()["id"]))
            return response.json()["id"]

        source_id = folder(f"Source {marker}")
        child_id = folder("Child", source_id)
        destination_id = folder(f"Destination {marker}")
        article = client.post("/admin/knowledge/articles", headers=headers,
                              json={"title": "Original", "folder_id": child_id})
        assert article.status_code == 201, article.text
        source_article_id = article.json()["id"]
        article_ids.append(uuid.UUID(source_article_id))
        body = {"type": "doc", "content": [{"type": "mediaEmbed", "attrs": {"assetId": str(uuid.uuid4())}}]}
        saved = client.put(f"/admin/knowledge/articles/{source_article_id}", headers=headers,
                           json={"title": "Original", "summary": "Summary", "body": body, "row_version": 1})
        assert saved.status_code == 200, saved.text
        published = client.post(f"/admin/knowledge/articles/{source_article_id}/revisions", headers=headers,
                                json={"revision_date": "2026-12-11", "description": "History", "row_version": 2})
        assert published.status_code == 201, published.text
        grant = client.post("/admin/knowledge/grants", headers=headers,
                            json={"target_type": "folder", "target_id": source_id,
                                  "subject_type": "employee", "subject_id": str(1_900_000_000 + int(marker[:5], 16))})
        assert grant.status_code == 201, grant.text
        request = {"target_type": "folder", "target_id": source_id,
                   "destination_id": destination_id, "title": "Copy of Source"}
        preview = client.post("/admin/knowledge/copy-preview", headers=headers, json=request)
        assert preview.status_code == 200, preview.text
        assert (preview.json()["folder_count"], preview.json()["article_count"]) == (2, 1)
        assert client.post("/admin/knowledge/copy", headers=headers, json=request).status_code == 422
        copied = client.post("/admin/knowledge/copy", headers=headers, json={**request, "confirmed": True})
        assert copied.status_code == 201, copied.text
        copied_root_id = uuid.UUID(copied.json()["id"])
        with SessionLocal() as db:
            copied_child = db.scalar(select(KnowledgeFolder).where(KnowledgeFolder.parent_id == copied_root_id))
            assert copied_child is not None and copied_child.title == "Child"
            folder_ids.extend([copied_root_id, copied_child.id])
            copy_placement = db.scalar(select(FolderArticle).where(FolderArticle.folder_id == copied_child.id))
            assert copy_placement is not None
            article_ids.append(copy_placement.article_id)
            duplicate = db.get(Article, copy_placement.article_id)
            assert duplicate is not None and duplicate.id != uuid.UUID(source_article_id)
            assert duplicate.copied_from_article_id == uuid.UUID(source_article_id)
            assert duplicate.body == body and duplicate.summary == "Summary"
            assert db.scalar(select(ArticleRevision.id).where(ArticleRevision.article_id == duplicate.id)) is None
            assert db.scalar(select(KnowledgeGrant.id).where(KnowledgeGrant.target_id.in_([copied_root_id, copied_child.id, duplicate.id]))) is None
        assert client.post("/admin/knowledge/copy-preview", headers=headers, json=request).status_code == 409
        article_request = {"target_type": "article", "target_id": source_article_id,
                           "destination_id": destination_id, "title": "Copied article"}
        article_preview = client.post("/admin/knowledge/copy-preview", headers=headers, json=article_request)
        assert article_preview.status_code == 200 and article_preview.json()["article_count"] == 1
        article_copy = client.post("/admin/knowledge/copy", headers=headers,
                                   json={**article_request, "confirmed": True})
        assert article_copy.status_code == 201, article_copy.text
        copied_article_id = uuid.UUID(article_copy.json()["id"])
        article_ids.append(copied_article_id)
        with SessionLocal() as db:
            copied_article = db.get(Article, copied_article_id)
            assert copied_article is not None and copied_article.body == body
            assert copied_article.copied_from_article_id == uuid.UUID(source_article_id)
            assert db.get(FolderArticle, copied_article_id).folder_id == uuid.UUID(destination_id)
            assert db.scalar(select(ArticleRevision.id).where(ArticleRevision.article_id == copied_article_id)) is None
    finally:
        with SessionLocal() as db:
            db.execute(delete(KnowledgeGrant).where(KnowledgeGrant.target_id.in_(folder_ids + article_ids)))
            db.execute(delete(ArticleRevision).where(ArticleRevision.article_id.in_(article_ids)))
            db.execute(delete(FolderArticle).where(FolderArticle.article_id.in_(article_ids)))
            db.execute(delete(Article).where(Article.id.in_(article_ids)))
            db.execute(delete(KnowledgeFolder).where(KnowledgeFolder.id.in_(folder_ids)))
            db.execute(delete(BrowserSession).where(BrowserSession.employee_id == admin_id))
            db.execute(delete(Employee).where(Employee.id == admin_id))
            db.commit()

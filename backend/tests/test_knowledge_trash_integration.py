import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.db import SessionLocal
from app.main import app
from app.models import Article, ArticleRevision, BrowserSession, Employee, FolderArticle, KnowledgeFolder, KnowledgeGrant


def test_trash_hides_tree_and_restore_keeps_history_and_acl():
    assert SessionLocal is not None
    marker = uuid.uuid4().hex[:9]
    admin_token, learner_token = f"trash-admin-{marker}", f"trash-learner-{marker}"
    with SessionLocal() as db:
        admin = Employee(bitrix_id=1_850_000_000 + int(marker[:5], 16), first_name="Trash", last_name="Admin", local_role="admin")
        learner = Employee(bitrix_id=1_860_000_000 + int(marker[:5], 16), first_name="Trash", last_name="Learner")
        db.add_all([admin, learner])
        db.flush()
        employee_ids = [admin.id, learner.id]
        learner_bitrix_id = learner.bitrix_id
        for token, employee in ((admin_token, admin), (learner_token, learner)):
            db.add(BrowserSession(token_hash=hashlib.sha256(token.encode()).hexdigest(), employee_id=employee.id,
                                  expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.commit()
    client = TestClient(app)
    admin_headers = {"Cookie": f"rtm_next_session={admin_token}"}
    learner_headers = {"Cookie": f"rtm_next_session={learner_token}"}
    folder_ids: list[uuid.UUID] = []
    article_ids: list[uuid.UUID] = []
    try:
        def make_folder(title: str, parent_id: str | None = None) -> str:
            response = client.post("/admin/knowledge/folders", headers=admin_headers,
                                   json={"title": title, "parent_id": parent_id})
            assert response.status_code == 201, response.text
            folder_ids.append(uuid.UUID(response.json()["id"]))
            return response.json()["id"]

        root_id = make_folder(f"Trash source {marker}")
        child_id = make_folder("Child", root_id)
        destination_id = make_folder(f"Trash destination {marker}")
        article = client.post("/admin/knowledge/articles", headers=admin_headers,
                              json={"title": "Article", "folder_id": child_id})
        assert article.status_code == 201, article.text
        article_id = article.json()["id"]
        article_ids.append(uuid.UUID(article_id))
        for target_type, target_id in (("folder", root_id), ("folder", child_id),
                                       ("folder", destination_id), ("article", article_id)):
            assert client.put(f"/admin/knowledge/{target_type}/{target_id}/workflow-status",
                              headers=admin_headers, json={"status": "active"}).status_code == 200
        published = client.post(f"/admin/knowledge/articles/{article_id}/revisions", headers=admin_headers,
                                json={"revision_date": "2026-12-11", "description": "Keep history", "row_version": 1})
        assert published.status_code == 201, published.text
        grant = client.post("/admin/knowledge/grants", headers=admin_headers,
                            json={"target_type": "folder", "target_id": root_id,
                                  "subject_type": "employee", "subject_id": str(learner_bitrix_id)})
        assert grant.status_code == 201, grant.text
        direct_grant = client.post("/admin/knowledge/grants", headers=admin_headers,
                                   json={"target_type": "article", "target_id": article_id,
                                         "subject_type": "employee", "subject_id": str(learner_bitrix_id)})
        assert direct_grant.status_code == 201, direct_grant.text
        assert client.get(f"/knowledge/articles/{article_id}", headers=learner_headers).status_code == 200
        request = {"target_type": "folder", "target_id": root_id}
        preview = client.post("/admin/knowledge/trash-preview", headers=admin_headers, json=request)
        assert preview.status_code == 200 and (preview.json()["folder_count"], preview.json()["article_count"]) == (2, 1)
        assert client.post("/admin/knowledge/trash", headers=admin_headers, json=request).status_code == 422
        trashed = client.post("/admin/knowledge/trash", headers=admin_headers,
                              json={**request, "confirmed": True})
        assert trashed.status_code == 200, trashed.text
        catalog = client.get("/admin/knowledge", headers=admin_headers).json()
        assert root_id not in {folder["id"] for folder in catalog["folders"]}
        assert child_id not in {folder["id"] for folder in catalog["folders"]}
        assert article_id not in {row["id"] for row in catalog["articles"]}
        assert client.get(f"/knowledge/articles/{article_id}", headers=learner_headers).status_code == 404
        assert article_id not in {row["id"] for row in client.get("/knowledge", headers=learner_headers).json()["articles"]}
        assert client.post("/admin/knowledge/copy-preview", headers=admin_headers,
                           json={"target_type": "folder", "target_id": root_id,
                                 "destination_id": destination_id}).status_code == 404
        trash = client.get("/admin/knowledge/trash", headers=admin_headers).json()
        assert root_id in {folder["id"] for folder in trash["folders"]}
        collision_id = make_folder(f"Trash source {marker}")
        restore = {"target_type": "folder", "target_id": root_id, "confirmed": True}
        assert client.post("/admin/knowledge/restore", headers=admin_headers, json=restore).status_code == 409
        restored = client.post("/admin/knowledge/restore", headers=admin_headers,
                               json={**restore, "destination_id": destination_id, "title": "Restored source"})
        assert restored.status_code == 200, restored.text
        assert restored.json()["id"] == root_id
        assert client.get(f"/knowledge/articles/{article_id}", headers=learner_headers).status_code == 200
        with SessionLocal() as db:
            assert db.get(ArticleRevision, uuid.UUID(published.json()["id"])).article_id == uuid.UUID(article_id)
            assert db.get(KnowledgeFolder, uuid.UUID(root_id)).parent_id == uuid.UUID(destination_id)
            assert db.get(KnowledgeFolder, uuid.UUID(collision_id)).id != uuid.UUID(root_id)
    finally:
        with SessionLocal() as db:
            db.execute(delete(KnowledgeGrant).where(KnowledgeGrant.target_id.in_(folder_ids + article_ids)))
            db.execute(delete(ArticleRevision).where(ArticleRevision.article_id.in_(article_ids)))
            db.execute(delete(FolderArticle).where(FolderArticle.article_id.in_(article_ids)))
            db.execute(delete(Article).where(Article.id.in_(article_ids)))
            db.execute(delete(KnowledgeFolder).where(KnowledgeFolder.id.in_(folder_ids)))
            db.execute(delete(BrowserSession).where(BrowserSession.employee_id.in_(employee_ids)))
            db.execute(delete(Employee).where(Employee.id.in_(employee_ids)))
            db.commit()

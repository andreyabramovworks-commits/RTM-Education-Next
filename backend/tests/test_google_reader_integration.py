import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db import SessionLocal
from app.main import app
from app.models import Article, BrowserSession, Employee, FolderArticle, KnowledgeFolder, KnowledgeGrant


def test_google_reader_checks_article_acl_before_fetch(monkeypatch):
    assert SessionLocal is not None
    marker = uuid.uuid4().hex
    token = f"google-reader-{marker}"
    teacher_token = f"google-teacher-{marker}"
    called = []
    image_called = []
    monkeypatch.setattr("app.google_reader.read_document", lambda file_id: called.append(file_id) or {
        "title": "Private document", "revision_id": "rev-1", "blocks": [{"type": "paragraph", "text": "Content"}],
        "fetched_at": "2026-11-26T00:00:00Z"})
    monkeypatch.setattr("app.google_reader.read_document_image", lambda file_id, object_id:
        image_called.append((file_id, object_id)) or (b"image", "image/png"))
    with SessionLocal() as db:
        admin = Employee(bitrix_id=1_500_000_000 + int(marker[:6], 16), first_name="Test", last_name="Admin", bitrix_admin=True)
        reader = Employee(bitrix_id=1_600_000_000 + int(marker[:6], 16), first_name="Test", last_name="Reader")
        teacher = Employee(bitrix_id=1_700_000_000 + int(marker[:6], 16), first_name="Test", last_name="Teacher", local_role="teacher")
        db.add_all([admin, reader, teacher]); db.flush()
        folder = KnowledgeFolder(title="Private", workflow_status="active")
        db.add(folder); db.flush()
        article = Article(title="A", workflow_status="active", body={"type": "doc", "content": [{"type": "google_document", "attrs": {
            "fileId": "source12345", "sourceUrl": "https://docs.google.com/document/d/source12345/edit"}}]},
            created_by=admin.id)
        db.add(article); db.flush()
        db.add(FolderArticle(article_id=article.id, folder_id=folder.id))
        db.add(BrowserSession(token_hash=hashlib.sha256(token.encode()).hexdigest(), employee_id=reader.id,
                              expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.add(BrowserSession(token_hash=hashlib.sha256(teacher_token.encode()).hexdigest(), employee_id=teacher.id,
                              expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.commit()
        ids = (admin.id, reader.id, teacher.id, folder.id, article.id)
        reader_bitrix_id = reader.bitrix_id
    try:
        client = TestClient(app)
        headers = {"Cookie": f"rtm_next_session={token}"}
        endpoint = f"/google/articles/{ids[4]}/documents/source12345"
        assert client.get(endpoint, headers=headers).status_code == 404
        image_endpoint = f"{endpoint}/images/image-1"
        assert client.get(image_endpoint, headers=headers).status_code == 404
        assert client.get(f"/google/articles/{ids[4]}/documents/other12345", headers=headers).status_code == 404
        assert called == []
        assert client.get("/google/admin/sources", headers=headers).status_code == 403
        teacher_headers = {"Cookie": f"rtm_next_session={teacher_token}"}
        assert client.get(endpoint, headers=teacher_headers).status_code == 200
        assert client.get(image_endpoint, headers=teacher_headers).status_code == 200
        with SessionLocal() as db:
            db.add(KnowledgeGrant(target_type="article", target_id=ids[4], subject_type="employee",
                                  subject_id=str(reader_bitrix_id), granted_by=ids[0]))
            db.commit()
        response = client.get(endpoint, headers=headers)
        assert response.status_code == 200, response.text
        assert response.json()["blocks"][0]["text"] == "Content"
        assert called == ["source12345", "source12345"]
        image_response = client.get(image_endpoint, headers=headers)
        assert image_response.status_code == 200
        assert image_response.content == b"image"
        assert image_response.headers["content-type"] == "image/png"
        assert image_called == [("source12345", "image-1"), ("source12345", "image-1")]
    finally:
        with SessionLocal() as db:
            db.execute(delete(KnowledgeGrant).where(KnowledgeGrant.target_id == ids[4]))
            db.execute(delete(FolderArticle).where(FolderArticle.article_id == ids[4]))
            db.execute(delete(Article).where(Article.id == ids[4]))
            db.execute(delete(KnowledgeFolder).where(KnowledgeFolder.id == ids[3]))
            db.execute(delete(BrowserSession).where(BrowserSession.token_hash.in_([
                hashlib.sha256(token.encode()).hexdigest(), hashlib.sha256(teacher_token.encode()).hexdigest()])))
            db.execute(delete(Employee).where(Employee.id.in_(ids[:3])))
            db.commit()

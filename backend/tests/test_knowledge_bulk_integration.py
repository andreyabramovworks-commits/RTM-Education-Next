import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db import SessionLocal
from app.main import app
from app.models import Article, BrowserSession, Employee, FolderArticle, KnowledgeFolder, KnowledgeGrant


def test_bulk_move_copy_trash_and_atomic_conflict():
    assert SessionLocal is not None
    marker = uuid.uuid4().hex[:9]
    token = f"bulk-{marker}"
    with SessionLocal() as db:
        admin = Employee(bitrix_id=1_780_000_000 + int(marker[:5], 16), first_name="Bulk", last_name="Admin", local_role="admin")
        db.add(admin)
        db.flush()
        admin_id = admin.id
        db.add(BrowserSession(token_hash=hashlib.sha256(token.encode()).hexdigest(), employee_id=admin_id,
                              expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.commit()
    client = TestClient(app)
    headers = {"Cookie": f"rtm_next_session={token}"}
    try:
        def create_folder(title, parent=None):
            response = client.post("/admin/knowledge/folders", headers=headers,
                                   json={"title": title, "parent_id": parent})
            assert response.status_code == 201, response.text
            return response.json()["id"]

        source = create_folder(f"Bulk source {marker}")
        destination = create_folder(f"Bulk destination {marker}")
        folder = create_folder("Movable", source)
        first = client.post("/admin/knowledge/articles", headers=headers,
                            json={"title": "First", "folder_id": source})
        assert first.status_code == 201, first.text
        article_id = first.json()["id"]
        items = [{"target_type": "folder", "target_id": folder},
                 {"target_type": "article", "target_id": article_id}]
        move = {"action": "move", "items": items, "destination_id": destination}
        preview = client.post("/admin/knowledge/bulk-preview", headers=headers, json=move)
        assert preview.status_code == 200, preview.text
        assert preview.json()["item_count"] == 2
        assert client.post("/admin/knowledge/bulk", headers=headers, json=move).status_code == 422
        collision = create_folder("First", destination)
        assert client.post("/admin/knowledge/bulk", headers=headers,
                           json={**move, "confirmed": True}).status_code == 409
        listing = client.get("/admin/knowledge", headers=headers).json()
        assert next(row for row in listing["folders"] if row["id"] == folder)["parent_id"] == source
        assert next(row for row in listing["articles"] if row["id"] == article_id)["folder_id"] == source
        assert client.post("/admin/knowledge/trash", headers=headers,
                           json={"target_type": "folder", "target_id": collision, "confirmed": True}).status_code == 200
        moved = client.post("/admin/knowledge/bulk", headers=headers, json={**move, "confirmed": True})
        assert moved.status_code == 200, moved.text
        listing = client.get("/admin/knowledge", headers=headers).json()
        assert next(row for row in listing["folders"] if row["id"] == folder)["parent_id"] == destination
        assert next(row for row in listing["articles"] if row["id"] == article_id)["folder_id"] == destination
        copy = {"action": "copy", "items": items, "destination_id": source}
        assert client.post("/admin/knowledge/bulk-preview", headers=headers, json=copy).status_code == 200
        copied = client.post("/admin/knowledge/bulk", headers=headers, json={**copy, "confirmed": True})
        assert copied.status_code == 200 and copied.json()["item_count"] == 2
        listing = client.get("/admin/knowledge", headers=headers).json()
        assert any(row["title"] == "Копия — Movable" and row["parent_id"] == source for row in listing["folders"])
        assert any(row["title"] == "Копия — First" and row["folder_id"] == source for row in listing["articles"])
        grant = {"action": "grant", "items": items, "subject_type": "employee",
                 "subject_id": str(1_780_000_000 + int(marker[:5], 16))}
        assert client.post("/admin/knowledge/bulk-preview", headers=headers, json=grant).status_code == 200
        assert client.post("/admin/knowledge/bulk", headers=headers,
                           json={**grant, "confirmed": True}).status_code == 200
        with SessionLocal() as db:
            assert db.query(KnowledgeGrant).filter(KnowledgeGrant.target_id.in_([uuid.UUID(folder), uuid.UUID(article_id)])).count() == 2
        trash = {"action": "trash", "items": items}
        assert client.post("/admin/knowledge/bulk-preview", headers=headers, json=trash).status_code == 200
        assert client.post("/admin/knowledge/bulk", headers=headers,
                           json={**trash, "confirmed": True}).status_code == 200
        listing = client.get("/admin/knowledge", headers=headers).json()
        assert folder not in {row["id"] for row in listing["folders"]}
        assert article_id not in {row["id"] for row in listing["articles"]}
    finally:
        with SessionLocal() as db:
            folders = db.query(KnowledgeFolder).filter(KnowledgeFolder.title.like(f"%{marker}%")).all()
            root_ids = [row.id for row in folders]
            all_folders = db.query(KnowledgeFolder).all()
            descendant_ids = set(root_ids)
            changed = True
            while changed:
                before = len(descendant_ids)
                descendant_ids.update(row.id for row in all_folders if row.parent_id in descendant_ids)
                changed = len(descendant_ids) != before
            article_ids = [row.article_id for row in db.query(FolderArticle).filter(FolderArticle.folder_id.in_(descendant_ids)).all()]
            db.execute(delete(KnowledgeGrant).where(KnowledgeGrant.target_id.in_(list(descendant_ids) + article_ids)))
            db.execute(delete(FolderArticle).where(FolderArticle.article_id.in_(article_ids)))
            db.execute(delete(Article).where(Article.id.in_(article_ids)))
            for row in all_folders:
                if row.id in descendant_ids:
                    row.parent_id = None
            db.flush()
            db.execute(delete(KnowledgeFolder).where(KnowledgeFolder.id.in_(descendant_ids)))
            db.execute(delete(BrowserSession).where(BrowserSession.employee_id == admin_id))
            db.execute(delete(Employee).where(Employee.id == admin_id))
            db.commit()

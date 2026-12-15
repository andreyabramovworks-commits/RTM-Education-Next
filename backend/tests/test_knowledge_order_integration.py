import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db import SessionLocal
from app.main import app
from app.models import BrowserSession, Employee, KnowledgeFolder


def test_folder_reorder_persists_and_rejects_incomplete_siblings():
    assert SessionLocal is not None
    token = f"order-{uuid.uuid4()}"
    with SessionLocal() as db:
        admin = Employee(bitrix_id=1_910_000_000 + int(uuid.uuid4().hex[:5], 16), first_name="Order", last_name="Admin", local_role="admin")
        db.add(admin)
        db.flush()
        employee_id = admin.id
        db.add(BrowserSession(token_hash=hashlib.sha256(token.encode()).hexdigest(), employee_id=employee_id,
                              expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.commit()
    client = TestClient(app)
    headers = {"Cookie": f"rtm_next_session={token}"}
    folder_ids: list[uuid.UUID] = []
    try:
        for title in ("А", "Б", "В"):
            response = client.post("/admin/knowledge/folders", headers=headers, json={"title": f"{title} {token}"})
            assert response.status_code == 201, response.text
            folder_ids.append(uuid.UUID(response.json()["id"]))
        incomplete = client.put("/admin/knowledge/folders/order", headers=headers,
                                json={"parent_id": None, "folder_ids": [str(folder_ids[0])]})
        assert incomplete.status_code == 422
        # The root may contain production folders, so reorder all siblings together.
        catalog = client.get("/admin/knowledge", headers=headers).json()
        roots = [row for row in catalog["folders"] if row["parent_id"] is None]
        ordered = [str(folder_ids[2])] + [row["id"] for row in roots if row["id"] != str(folder_ids[2])]
        response = client.put("/admin/knowledge/folders/order", headers=headers,
                              json={"parent_id": None, "folder_ids": ordered})
        assert response.status_code == 200, response.text
        refreshed = client.get("/admin/knowledge", headers=headers).json()
        assert [row["id"] for row in refreshed["folders"] if row["parent_id"] is None][0] == str(folder_ids[2])
    finally:
        with SessionLocal() as db:
            db.execute(delete(KnowledgeFolder).where(KnowledgeFolder.id.in_(folder_ids)))
            db.execute(delete(BrowserSession).where(BrowserSession.employee_id == employee_id))
            db.execute(delete(Employee).where(Employee.id == employee_id))
            db.commit()

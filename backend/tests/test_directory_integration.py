import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select

from app import directory
from app.db import SessionLocal
from app.models import BrowserSession, Department, Employee


def test_directory_photo_accepts_portal_cdn_and_rejects_other_sources():
    url = "https://cdn-ru.bitrix24.ru/b37359052/resize_cache/main/avatar.jpg"
    assert directory.bitrix_photo_url(url) == url
    assert directory.bitrix_photo_url("https://cdn-ru.bitrix24.ru/another-portal/avatar.jpg") is None
    assert directory.bitrix_photo_url("https://cdn-ru.bitrix24.ru.example.org/b37359052/avatar.jpg") is None
    assert directory.bitrix_photo_url("http://cdn-ru.bitrix24.ru/b37359052/avatar.jpg") is None


def test_directory_revokes_sessions_after_bitrix_admin_demotion(monkeypatch):
    bitrix_id = 1_600_000_000 + int(uuid.uuid4().hex[:6], 16)
    token_hash = uuid.uuid4().hex
    with SessionLocal() as db:
        admin = Employee(bitrix_id=bitrix_id, first_name="Former", last_name="Admin", bitrix_admin=True)
        db.add(admin)
        db.flush()
        db.add(BrowserSession(token_hash=token_hash, employee_id=admin.id,
            expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.commit()
    monkeypatch.setattr(directory, "list_users", lambda _token: [{
        "ID": str(bitrix_id), "NAME": "Former", "LAST_NAME": "Admin", "ACTIVE": True,
        "ADMIN": False, "UF_DEPARTMENT": []}])
    try:
        with SessionLocal() as db:
            directory.sync_directory(db, "test-token")
            person = db.scalar(select(Employee).where(Employee.bitrix_id == bitrix_id))
            assert person is not None and not person.bitrix_admin
            assert db.get(BrowserSession, token_hash) is None
    finally:
        with SessionLocal() as db:
            db.execute(delete(Employee).where(Employee.bitrix_id == bitrix_id))
            db.commit()


def test_directory_sync_preserves_assigned_role_and_deactivates_removed_user(monkeypatch):
    assert SessionLocal is not None
    first_id = 1_600_000_000 + int(uuid.uuid4().hex[:6], 16)
    second_id = first_id + 1
    with SessionLocal() as db:
        db.add(Employee(bitrix_id=first_id, first_name="Old", last_name="Name", local_role="editor"))
        db.commit()
    monkeypatch.setattr(directory, "list_users", lambda _token: [
        {"ID": str(first_id), "NAME": "New", "LAST_NAME": "Name", "ACTIVE": True,
         "WORK_POSITION": "Преподаватель", "PERSONAL_PHOTO": "/upload/main/avatar.jpg",
         "UF_DEPARTMENT": [first_id]},
        {"ID": str(second_id), "NAME": "Inactive", "LAST_NAME": "User", "ACTIVE": False},
    ])
    monkeypatch.setattr(directory, "list_departments", lambda _token: [
        {"ID": str(first_id), "NAME": "Test department", "PARENT": "0"},
    ])
    try:
        with SessionLocal() as db:
            assert directory.sync_directory(db, "test-token") == 2
            assert directory.sync_structure(db, "test-token") == 1
            first = db.scalar(select(Employee).where(Employee.bitrix_id == first_id))
            second = db.scalar(select(Employee).where(Employee.bitrix_id == second_id))
            assert first is not None and first.first_name == "New" and first.effective_role == "editor"
            assert first.department_ids == [first_id]
            assert first.position == "Преподаватель"
            assert first.photo_url == "https://rtm-group.bitrix24.ru/upload/main/avatar.jpg"
            assert db.get(Department, first_id).title == "Test department"
            assert second is not None and not second.active
    finally:
        with SessionLocal() as db:
            db.execute(delete(Employee).where(Employee.bitrix_id.in_([first_id, second_id])))
            db.execute(delete(Department).where(Department.bitrix_id == first_id))
            db.commit()

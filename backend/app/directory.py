import logging
from datetime import datetime, timezone
from urllib.parse import urlparse

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.bitrix import list_departments, list_users
from app.models import BrowserSession, Department, Employee

logger = logging.getLogger(__name__)


def bitrix_photo_url(value: object) -> str | None:
    """Accept this portal and its observed Bitrix CDN photo storage."""
    raw = str(value or "").strip()
    if raw.startswith("/upload/"):
        return f"https://rtm-group.bitrix24.ru{raw}"[:1000]
    parsed = urlparse(raw)
    if parsed.scheme == "https" and parsed.hostname == "rtm-group.bitrix24.ru" and parsed.path.startswith("/upload/"):
        return raw[:1000]
    if (parsed.scheme == "https" and parsed.hostname == "cdn-ru.bitrix24.ru"
            and parsed.path.startswith("/b37359052/") and not parsed.username and not parsed.password):
        return raw[:1000]
    return None


def sync_directory(db: Session, access_token: str) -> int:
    users = list_users(access_token)
    now = datetime.now(timezone.utc)
    count = 0
    previous_admins = set(db.scalars(select(Employee.bitrix_id).where(Employee.bitrix_admin.is_(True))).all())
    revoke_ids: set[int] = set()
    for user in users:
        if user.get("USER_TYPE", "employee") != "employee":
            continue
        try:
            bitrix_id = int(user["ID"])
        except (ValueError, TypeError, KeyError):
            logger.warning("Skipping Bitrix user with invalid ID")
            continue
        if bitrix_id <= 0:
            continue
        active_value = user.get("ACTIVE", True)
        active = active_value in (True, "Y", "true", "1", 1)
        admin_value = user.get("ADMIN")
        admin_known = admin_value is not None
        bitrix_admin = admin_value in (True, "Y", "true", "1", 1)
        values = {
            "bitrix_id": bitrix_id,
            "first_name": str(user.get("NAME") or "")[:160],
            "last_name": str(user.get("LAST_NAME") or "")[:160],
            "email": str(user.get("EMAIL") or "")[:320] or None,
            "position": str(user.get("WORK_POSITION") or "")[:240] or None,
            "photo_url": bitrix_photo_url(user.get("PERSONAL_PHOTO")),
            "active": active,
            "department_ids": sorted({int(value) for value in user.get("UF_DEPARTMENT", [])
                                      if str(value).isdigit() and int(value) > 0}),
            "first_seen_at": now,
            "updated_at": now,
        }
        if admin_known:
            values["bitrix_admin"] = bitrix_admin
        if not active or (admin_known and bitrix_id in previous_admins and not bitrix_admin):
            revoke_ids.add(bitrix_id)
        statement = insert(Employee).values(**values).on_conflict_do_update(
            index_elements=[Employee.bitrix_id],
            set_={key: values[key] for key in ("first_name", "last_name", "email", "position", "photo_url", "active", "department_ids", "updated_at", "bitrix_admin") if key in values},
        )
        db.execute(statement)
        count += 1
    if revoke_ids:
        db.execute(delete(BrowserSession).where(BrowserSession.employee_id.in_(
            select(Employee.id).where(Employee.bitrix_id.in_(revoke_ids)))))
    db.commit()
    return count


def sync_structure(db: Session, access_token: str) -> int:
    rows = list_departments(access_token)
    now = datetime.now(timezone.utc)
    count = 0
    for row in rows:
        try:
            bitrix_id = int(row["ID"])
            parent_id = int(row.get("PARENT") or 0) or None
            head_bitrix_id = int(row.get("UF_HEAD") or 0) or None
        except (KeyError, ValueError, TypeError):
            logger.warning("Skipping invalid Bitrix department")
            continue
        if bitrix_id <= 0:
            continue
        values = {"bitrix_id": bitrix_id, "parent_id": parent_id,
                  "head_bitrix_id": head_bitrix_id,
                  "title": str(row.get("NAME") or "")[:240], "updated_at": now}
        db.execute(insert(Department).values(**values).on_conflict_do_update(
            index_elements=[Department.bitrix_id], set_={key: values[key] for key in ("parent_id", "head_bitrix_id", "title", "updated_at")}))
        count += 1
    db.commit()
    return count

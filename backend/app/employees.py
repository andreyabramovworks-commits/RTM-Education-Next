import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import (Article, Assignment, AssignmentAction, AssignmentCampaign, Course,
                        Department, Employee, FolderArticle, ItemCompletion, KnowledgeFolder,
                        KnowledgeGrant, RoleChangeAudit, TestAttempt, TestCompletionReward)
from app.permissions import require_role

router = APIRouter(prefix="/admin/employees", tags=["employees"])
ASSIGNABLE = {"employee", "teacher", "editor", "admin"}


class RoleChange(BaseModel):
    role: str
    reason: str = Field(min_length=10, max_length=1000)


def employee_data(employee: Employee) -> dict:
    return {"id": str(employee.id), "bitrix_id": employee.bitrix_id,
            "name": f"{employee.first_name} {employee.last_name}".strip(),
            "local_role": employee.local_role, "effective_role": employee.effective_role,
            "active": employee.active, "position": employee.position,
            "photo_url": employee.photo_url, "department_ids": employee.department_ids}


def _period_start(period: str):
    now = datetime.now(timezone.utc)
    return now - timedelta(days=30 if period == "30d" else 90) if period in ("30d", "90d") else None


@router.get("/insights")
def employee_insights(period: str = Query(default="all", pattern="^(all|30d|90d)$"),
                      db: Session = Depends(get_db), _actor: Employee = Depends(require_role("editor"))):
    """Summary and score table from recorded test rewards, without invented totals."""
    people = db.scalars(select(Employee).order_by(Employee.last_name, Employee.first_name)).all()
    departments = db.scalars(select(Department).order_by(Department.title)).all()
    since = _period_start(period)
    rewards = select(Assignment.employee_id, func.coalesce(func.sum(TestCompletionReward.points), 0)).join(
        TestCompletionReward, TestCompletionReward.assignment_id == Assignment.id)
    if since is not None:
        rewards = rewards.where(TestCompletionReward.awarded_at >= since)
    scores = dict(db.execute(rewards.group_by(Assignment.employee_id)).all())
    active_assignments = dict(db.execute(select(Assignment.employee_id, func.count()).where(
        Assignment.status.in_(["not_started", "in_progress", "pending_review", "returned"])
    ).group_by(Assignment.employee_id)).all())
    last_actions = dict(db.execute(select(Assignment.employee_id, func.max(AssignmentAction.occurred_at)).join(
        AssignmentAction, AssignmentAction.assignment_id == Assignment.id).group_by(Assignment.employee_id)).all())
    department_by_id = {row.bitrix_id: row for row in departments}
    rows = []
    for person in people:
        own_departments = [department_by_id[int(id)] for id in person.department_ids if str(id).isdigit() and int(id) in department_by_id]
        headed = [row for row in departments if row.head_bitrix_id == person.bitrix_id]
        rows.append({**employee_data(person), "departments": [row.title for row in own_departments],
                     "head_departments": [row.title for row in headed], "score": int(scores.get(person.id, 0)),
                     "in_learning": int(active_assignments.get(person.id, 0)),
                     "last_at": last_actions.get(person.id).isoformat() if last_actions.get(person.id) else None})
    rows.sort(key=lambda row: (-row["score"], row["name"]))
    return {"employees": rows, "departments": [{"id": row.bitrix_id, "title": row.title,
            "parent_id": row.parent_id, "head_bitrix_id": row.head_bitrix_id} for row in departments],
            "totals": {"employees": len(people), "heads": len({row.head_bitrix_id for row in departments if row.head_bitrix_id}),
                       "learning": sum(1 for row in rows if row["in_learning"] > 0), "points": sum(row["score"] for row in rows)}}


@router.get("/{employee_id}/insights")
def employee_detail(employee_id: uuid.UUID, period: str = Query(default="all", pattern="^(all|30d|90d)$"),
                    db: Session = Depends(get_db), _actor: Employee = Depends(require_role("editor"))):
    person = db.get(Employee, employee_id)
    if person is None:
        raise HTTPException(404)
    departments = db.scalars(select(Department)).all()
    by_department = {row.bitrix_id: row for row in departments}
    own_ids = {int(value) for value in person.department_ids}
    ancestor_ids = set(own_ids)
    for own in own_ids:
        cursor = own
        seen = set()
        while cursor in by_department and cursor not in seen:
            seen.add(cursor)
            parent = by_department[cursor].parent_id
            if parent is None:
                break
            ancestor_ids.add(parent)
            cursor = parent
    head_ids = {row.bitrix_id for row in departments if row.head_bitrix_id == person.bitrix_id}
    grants = db.scalars(select(KnowledgeGrant)).all()
    relevant = [row for row in grants if
        (row.subject_type == "employee" and row.subject_id == str(person.bitrix_id)) or
        (row.subject_type == "department" and row.subject_id in {str(value) for value in own_ids}) or
        (row.subject_type == "subdepartment" and row.subject_id in {str(value) for value in ancestor_ids}) or
        (row.subject_type == "department_head" and row.subject_id in {str(value) for value in head_ids})]
    folder_ids = {row.target_id for row in relevant if row.target_type == "folder"}
    article_ids = {row.target_id for row in relevant if row.target_type == "article"}
    folders = db.scalars(select(KnowledgeFolder).where(KnowledgeFolder.deleted_at.is_(None))).all()
    folder_by_id = {row.id: row for row in folders}
    placements = db.scalars(select(FolderArticle)).all()
    for placement in placements:
        cursor = placement.folder_id
        visited = set()
        while cursor in folder_by_id and cursor not in visited:
            visited.add(cursor)
            if cursor in folder_ids:
                article_ids.add(placement.article_id)
                break
            cursor = folder_by_id[cursor].parent_id
    articles = {row.id: row for row in db.scalars(select(Article).where(Article.id.in_(article_ids), Article.deleted_at.is_(None))).all()} if article_ids else {}
    targets = []
    for grant in relevant:
        material = folder_by_id.get(grant.target_id) if grant.target_type == "folder" else articles.get(grant.target_id)
        if material is None:
            continue
        targets.append({"id": str(grant.target_id), "type": grant.target_type, "title": material.title,
                        "source": grant.subject_type, "department": by_department.get(int(grant.subject_id)).title if grant.subject_type != "employee" and grant.subject_id.isdigit() and int(grant.subject_id) in by_department else None})
    assignments = db.scalars(select(Assignment).where(Assignment.employee_id == person.id).order_by(Assignment.assigned_at.desc())).all()
    campaign_ids = {row.campaign_id for row in assignments}
    campaigns = {row.id: row for row in db.scalars(select(AssignmentCampaign).where(AssignmentCampaign.id.in_(campaign_ids))).all()} if campaign_ids else {}
    since = _period_start(period)
    actions = db.scalars(select(AssignmentAction).where(AssignmentAction.assignment_id.in_([row.id for row in assignments]),
        AssignmentAction.occurred_at >= datetime.now(timezone.utc) - timedelta(days=365)).order_by(AssignmentAction.occurred_at.desc()).limit(200)).all() if assignments else []
    if since is not None:
        actions = [row for row in actions if row.occurred_at >= since]
    actors = {row.id: row for row in db.scalars(select(Employee).where(Employee.id.in_({row.actor_id for row in actions}))).all()} if actions else {}
    assignment_by_id = {row.id: row for row in assignments}
    activity = [{"id": str(row.id), "at": row.occurred_at.isoformat(), "type": row.action,
                 "title": (row.details or {}).get("title") or (campaigns[assignment_by_id[row.assignment_id].campaign_id].title if assignment_by_id[row.assignment_id].campaign_id in campaigns else row.action),
                 "reason": row.reason, "actor": f"{actors[row.actor_id].first_name} {actors[row.actor_id].last_name}" if row.actor_id in actors else None}
                for row in actions]
    attempt_rows = db.scalars(select(TestAttempt).where(TestAttempt.assignment_id.in_([row.id for row in assignments]))).all() if assignments else []
    attempts = [{"id": str(row.id), "at": (row.submitted_at or row.started_at).isoformat(),
                 "type": "test_attempt", "title": campaigns[assignment_by_id[row.assignment_id].campaign_id].title if assignment_by_id[row.assignment_id].campaign_id in campaigns else "Тест",
                 "status": row.status} for row in attempt_rows if since is None or (row.submitted_at or row.started_at) >= since]
    rewards = db.scalars(select(TestCompletionReward).where(TestCompletionReward.assignment_id.in_([row.id for row in assignments])).order_by(TestCompletionReward.awarded_at.desc())).all() if assignments else []
    reward_rows = [{"id": str(row.id), "at": row.awarded_at.isoformat(), "points": row.points,
                    "title": campaigns[assignment_by_id[row.assignment_id].campaign_id].title if assignment_by_id[row.assignment_id].campaign_id in campaigns else "Тест"}
                   for row in rewards if since is None or row.awarded_at >= since]
    from app.knowledge import visible_article_ids
    visible_ids = visible_article_ids(db, person, folders, placements)
    return {"employee": employee_data(person), "head_departments": [by_department[id].title for id in head_ids],
            "access": targets, "accessible_articles": len(visible_ids),
            "assignments": [{"id": str(row.id), "title": campaigns[row.campaign_id].title if row.campaign_id in campaigns else "Назначение",
                             "target_type": campaigns[row.campaign_id].target_type if row.campaign_id in campaigns else "unknown",
                             "status": row.status, "assigned_at": row.assigned_at.isoformat(),
                             "completed_at": row.completed_at.isoformat() if row.completed_at else None} for row in assignments],
            "activity": sorted(activity + attempts, key=lambda row: row["at"], reverse=True),
            "rewards": reward_rows, "points": sum(row["points"] for row in reward_rows)}


@router.get("/departments")
def list_departments(db: Session = Depends(get_db), _actor: Employee = Depends(require_role("teacher"))):
    rows = db.scalars(select(Department).order_by(Department.title, Department.bitrix_id)).all()
    return [{"id": row.bitrix_id, "parent_id": row.parent_id, "head_bitrix_id": row.head_bitrix_id, "title": row.title} for row in rows]


@router.get("/recipients")
def search_recipients(search: str = Query(default="", max_length=160),
                      db: Session = Depends(get_db), _actor: Employee = Depends(require_role("teacher"))):
    query = select(Employee).where(Employee.active.is_(True))
    if search.strip():
        escaped = search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        condition = or_(Employee.first_name.ilike(f"%{escaped}%", escape="\\"),
                        Employee.last_name.ilike(f"%{escaped}%", escape="\\"))
        if search.strip().isdigit():
            condition = or_(condition, Employee.bitrix_id == int(search.strip()))
        query = query.where(condition)
    rows = db.scalars(query.order_by(Employee.last_name, Employee.first_name, Employee.id).limit(50)).all()
    return [{"bitrix_id": row.bitrix_id, "name": f"{row.first_name} {row.last_name}".strip(),
             "photo_url": row.photo_url,
             "can_review": row.effective_role in ("teacher", "editor", "admin", "developer")}
            for row in rows]


@router.get("/grant-directory")
def grant_directory(db: Session = Depends(get_db), _actor: Employee = Depends(require_role("admin"))):
    """Active Bitrix employees for the knowledge access picker."""
    rows = db.scalars(select(Employee).where(Employee.active.is_(True)).order_by(
        Employee.last_name, Employee.first_name, Employee.bitrix_id)).all()
    return [{"bitrix_id": row.bitrix_id,
             "name": f"{row.first_name} {row.last_name}".strip(),
             "photo_url": row.photo_url,
             "department_ids": row.department_ids} for row in rows]


@router.get("")
def list_employees(
    offset: int = Query(default=0, ge=0), limit: int = Query(default=50, ge=1, le=100),
    search: str = Query(default="", max_length=160),
    db: Session = Depends(get_db), _actor: Employee = Depends(require_role("admin")),
):
    query = select(Employee)
    if search.strip():
        value = search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        condition = or_(Employee.first_name.ilike(f"%{value}%", escape="\\"),
            Employee.last_name.ilike(f"%{value}%", escape="\\"),
            func.concat_ws(" ", Employee.first_name, Employee.last_name).ilike(f"%{value}%", escape="\\"))
        if search.strip().isdigit():
            condition = or_(condition, Employee.bitrix_id == int(search.strip()))
        query = query.where(condition)
    rows = db.scalars(query.order_by(Employee.last_name, Employee.first_name, Employee.id).offset(offset).limit(limit)).all()
    return [employee_data(row) for row in rows]


@router.put("/{employee_id}/role")
def change_role(employee_id: uuid.UUID, payload: RoleChange, db: Session = Depends(get_db), actor: Employee = Depends(require_role("admin"))):
    if payload.role not in ASSIGNABLE:
        raise HTTPException(422, "Role cannot be assigned")
    reason = payload.reason.strip()
    if len(reason) < 10:
        raise HTTPException(422, "Reason must contain at least 10 non-space characters")
    employee = db.scalar(select(Employee).where(Employee.id == employee_id).with_for_update())
    if employee is None:
        raise HTTPException(404)
    if employee.bitrix_id == 36 or employee.id == actor.id:
        raise HTTPException(403, "Protected role")
    if not employee.active:
        raise HTTPException(409, "Inactive employee")
    old_role = employee.local_role
    if old_role == payload.role:
        return employee_data(employee)
    employee.local_role = payload.role
    db.add(RoleChangeAudit(actor_id=actor.id, employee_id=employee.id, old_role=old_role,
                           new_role=payload.role, reason=reason))
    db.commit()
    return employee_data(employee)

"""Read-only history of launched assignments for the review center."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, distinct, func, or_, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import (AnswerReview, AnswerSubmission, ArticleRevision, Assignment, AssignmentAction, AttemptQuestion,
    AssignmentCampaign, Employee, ItemCompletion, ReviewTask,
    RevisionAcknowledgement, TestAttempt, TestCompletionReward)
from app.permissions import require_role

router = APIRouter(prefix="/admin/review-center/statistics", tags=["review-center"])
TARGETS = {"materials": ("article_revision", "course_article", "course_test"),
           "courses": ("course",)}


def base_query(context: str, search: str, status: str | None,
               date_from: datetime | None, date_to: datetime | None):
    query = select(Assignment.id.label("id"), Assignment.employee_id,
        Assignment.campaign_id, Assignment.status, Assignment.assigned_at,
        Assignment.completed_at, Assignment.due_at, Assignment.history_snapshot,
        AssignmentCampaign.target_id, AssignmentCampaign.target_type,
        AssignmentCampaign.title.label("campaign_title"),
        Employee.first_name, Employee.last_name, Employee.bitrix_id,
        Employee.position, Employee.photo_url).join(
        AssignmentCampaign, AssignmentCampaign.id == Assignment.campaign_id).join(
        Employee, Employee.id == Assignment.employee_id).where(
        AssignmentCampaign.launched_at.is_not(None),
        AssignmentCampaign.target_type.in_(TARGETS[context]))
    if status:
        query = query.where(Assignment.status == status)
    if date_from:
        query = query.where(Assignment.completed_at >= date_from)
    if date_to:
        query = query.where(Assignment.completed_at <= date_to)
    if search.strip():
        escaped = search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        term = f"%{escaped}%"
        query = query.where(or_(AssignmentCampaign.title.ilike(term, escape="\\"),
            Assignment.history_snapshot["target_title"].astext.ilike(term, escape="\\"),
            Assignment.history_snapshot["employee_name"].astext.ilike(term, escape="\\"),
            Employee.first_name.ilike(term, escape="\\"),
            Employee.last_name.ilike(term, escape="\\")))
    return query


def identity(row, db: Session | None = None) -> dict:
    snapshot = row.history_snapshot or {}
    revision = db.get(ArticleRevision, row.target_id) if db and row.target_type == "article_revision" else None
    return {"id": str(row.id), "campaign_id": str(row.campaign_id),
        "target_id": str(row.target_id), "target_type": row.target_type,
        "target_title": snapshot.get("target_title") or row.campaign_title,
        "campaign_title": snapshot.get("campaign_title") or row.campaign_title,
        "employee_id": str(row.employee_id),
        "employee_name": snapshot.get("employee_name") or f"{row.first_name} {row.last_name}".strip(),
        "bitrix_id": snapshot.get("bitrix_id") or row.bitrix_id,
        "position": snapshot.get("position") or row.position,
        "photo_url": snapshot.get("photo_url") or row.photo_url,
        "revision_number": snapshot.get("revision_number") or (revision.revision_no if revision else None),
        "revision_date": snapshot.get("revision_date") or (revision.revision_date.isoformat() if revision else None),
        "status": row.status,
        "assigned_at": row.assigned_at.isoformat(),
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
        "due_at": row.due_at.isoformat() if row.due_at else None,
        "snapshot_available": bool(snapshot)}


@router.get("")
def statistics(context: str = Query(pattern="^(materials|courses)$"),
               group: str = Query(default="targets", pattern="^(targets|employees)$"),
               search: str = Query(default="", max_length=240),
               status: str | None = Query(default=None, pattern="^(not_started|in_progress|pending_review|returned|completed|exempted|cancelled)$"),
               date_from: datetime | None = None, date_to: datetime | None = None,
               limit: int = Query(default=30, ge=1, le=100), offset: int = Query(default=0, ge=0),
               db: Session = Depends(get_db), _actor: Employee = Depends(require_role("teacher"))):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(422, "Invalid completion date range")
    source = base_query(context, search, status, date_from, date_to).subquery()
    key = (source.c.target_type, source.c.target_id) if group == "targets" else (source.c.employee_id,)
    grouped = select(*key,
        func.count(source.c.id).label("assigned"),
        func.count(source.c.id).filter(source.c.status == "completed").label("completed"),
        func.count(source.c.id).filter(source.c.status == "exempted").label("exempted"),
        func.max(source.c.completed_at).label("latest_completed_at"),
        func.max(source.c.assigned_at).label("latest_assigned_at"),
    ).group_by(*key).subquery()
    total = db.scalar(select(func.count()).select_from(grouped)) or 0
    rows = db.execute(select(grouped).order_by(grouped.c.latest_completed_at.desc().nullslast(),
        grouped.c.latest_assigned_at.desc()).limit(limit).offset(offset)).mappings().all()
    serialized = []
    for row in rows:
        match = and_(source.c.target_type == row["target_type"], source.c.target_id == row["target_id"]) if group == "targets" else source.c.employee_id == row["employee_id"]
        sample = db.execute(select(source).where(match).order_by(source.c.assigned_at.desc()).limit(1)).one()
        item = identity(sample, db)
        item.update(assigned=row["assigned"], completed=row["completed"], exempted=row["exempted"],
            latest_completed_at=row["latest_completed_at"].isoformat() if row["latest_completed_at"] else None)
        serialized.append(item)
    summary = db.execute(select(func.count(source.c.id).label("assigned"),
        func.count(source.c.id).filter(source.c.status == "completed").label("completed"),
        func.count(distinct(source.c.employee_id)).label("employees"),
        func.count(distinct(source.c.target_id)).label("targets"))).mappings().one()
    return {"rows": serialized, "total": total, "offset": offset, "limit": limit,
        "summary": dict(summary)}


@router.get("/assignments")
def statistics_assignments(context: str = Query(pattern="^(materials|courses)$"),
                           target_id: uuid.UUID | None = None, target_type: str | None = None,
                           employee_id: uuid.UUID | None = None,
                           limit: int = Query(default=50, ge=1, le=100), offset: int = Query(default=0, ge=0),
                           db: Session = Depends(get_db), _actor: Employee = Depends(require_role("teacher"))):
    if (target_id is None) == (employee_id is None):
        raise HTTPException(422, "Choose a target or employee")
    source = base_query(context, "", None, None, None).subquery()
    query = select(source)
    if target_id:
        if target_type not in TARGETS[context]:
            raise HTTPException(422, "Invalid target type")
        query = query.where(source.c.target_id == target_id, source.c.target_type == target_type)
    else:
        query = query.where(source.c.employee_id == employee_id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(query.order_by(source.c.completed_at.desc().nullslast(),
        source.c.assigned_at.desc()).limit(limit).offset(offset)).all()
    return {"rows": [identity(row, db) for row in rows], "total": total,
        "offset": offset, "limit": limit}


@router.get("/assignments/{assignment_id}")
def statistics_detail(assignment_id: uuid.UUID, db: Session = Depends(get_db),
                      _actor: Employee = Depends(require_role("teacher"))):
    assignment = db.get(Assignment, assignment_id)
    campaign = db.get(AssignmentCampaign, assignment.campaign_id) if assignment else None
    if not campaign or not campaign.launched_at or campaign.target_type not in TARGETS["materials"] + TARGETS["courses"]:
        raise HTTPException(404)
    employee = db.get(Employee, assignment.employee_id)
    revision = db.get(ArticleRevision, campaign.target_id) if campaign.target_type == "article_revision" else None
    snapshot = assignment.history_snapshot or {}
    actions = db.scalars(select(AssignmentAction).where(AssignmentAction.assignment_id == assignment_id)
        .order_by(AssignmentAction.occurred_at)).all()
    attempts = db.scalars(select(TestAttempt).where(TestAttempt.assignment_id == assignment_id)
        .order_by(TestAttempt.attempt_no)).all()
    completions = {str(row.course_item_id): row.completed_at.isoformat() for row in db.scalars(
        select(ItemCompletion).where(ItemCompletion.assignment_id == assignment_id)).all()}
    acknowledgements = db.scalars(select(RevisionAcknowledgement).where(
        RevisionAcknowledgement.assignment_id == assignment_id)).all()
    manual = next((row for row in actions if row.action == "confirm_complete"), None)
    passed = next((row for row in attempts if row.status == "passed"), None)
    method = ("manual" if manual else "test" if passed else acknowledgements[0].method if acknowledgements else "button" if
        (assignment.status == "completed" and campaign.target_type in ("article_revision", "course_article")) else None)
    rewards = {row.attempt_id: row.points for row in db.scalars(select(TestCompletionReward).where(
        TestCompletionReward.assignment_id == assignment_id)).all()}
    review_ids = {row.attempt_id: str(row.id) for row in db.scalars(select(ReviewTask).where(
        ReviewTask.attempt_id.in_([attempt.id for attempt in attempts]))).all()} if attempts else {}
    review_rows = db.execute(select(AnswerReview.decision, AnswerReview.comment,
        AnswerReview.created_at, AnswerReview.reviewer_id, AttemptQuestion.prompt).join(
        AnswerSubmission, AnswerSubmission.id == AnswerReview.submission_id).join(
        AttemptQuestion, AttemptQuestion.id == AnswerSubmission.attempt_question_id).join(
        TestAttempt, TestAttempt.id == AttemptQuestion.attempt_id).where(
        TestAttempt.assignment_id == assignment_id).order_by(AnswerReview.created_at)).all()
    actor_ids = {row.actor_id for row in actions} | {row.reviewer_id for row in review_rows}
    actor_names = {row.id: f"{row.first_name} {row.last_name}".strip() for row in db.scalars(
        select(Employee).where(Employee.id.in_(actor_ids))).all()} if actor_ids else {}
    sections = []
    for section in snapshot.get("sections", []):
        sections.append({**section, "items": [{**item,
            "completed_at": completions.get(item["id"])} for item in section["items"]]})
    return {"id": str(assignment.id), "campaign_id": str(campaign.id),
        "target_type": campaign.target_type, "target_id": str(campaign.target_id),
        "target_title": snapshot.get("target_title") or campaign.title,
        "campaign_title": snapshot.get("campaign_title") or campaign.title,
        "employee_name": snapshot.get("employee_name") or f"{employee.first_name} {employee.last_name}".strip(),
        "bitrix_id": snapshot.get("bitrix_id") or employee.bitrix_id,
        "position": snapshot.get("position") or employee.position,
        "photo_url": snapshot.get("photo_url") or employee.photo_url,
        "revision_number": snapshot.get("revision_number") or (revision.revision_no if revision else None),
        "revision_date": snapshot.get("revision_date") or (revision.revision_date.isoformat() if revision else None),
        "snapshot_available": bool(snapshot), "sections": sections,
        "status": assignment.status, "confirmation_method": method,
        "assigned_at": assignment.assigned_at.isoformat(),
        "due_at": assignment.due_at.isoformat() if assignment.due_at else None,
        "completed_at": assignment.completed_at.isoformat() if assignment.completed_at else None,
        "attempts": [{"id": str(attempt.id), "attempt_no": attempt.attempt_no,
            "status": attempt.status, "correct_count": attempt.correct_count,
            "auto_count": attempt.auto_count, "reward_points": rewards.get(attempt.id, 0),
            "started_at": attempt.started_at.isoformat(),
            "submitted_at": attempt.submitted_at.isoformat() if attempt.submitted_at else None,
            "review_id": review_ids.get(attempt.id)} for attempt in attempts],
        "history": [{"action": action.action, "reason": action.reason,
            "actor_name": actor_names.get(action.actor_id),
            "occurred_at": action.occurred_at.isoformat()} for action in actions],
        "review_decisions": [{"question": row.prompt, "decision": row.decision,
            "comment": row.comment, "reviewer_name": actor_names.get(row.reviewer_id),
            "created_at": row.created_at.isoformat()} for row in review_rows]}

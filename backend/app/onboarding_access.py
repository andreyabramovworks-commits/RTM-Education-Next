"""Short lived read access to one example article during the guided tour."""

import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Article, Assignment, AssignmentCampaign, Employee


def active_article_id(db: Session, employee: Employee) -> uuid.UUID | None:
    row = db.scalar(select(Assignment).join(AssignmentCampaign,
        AssignmentCampaign.id == Assignment.campaign_id).where(
        Assignment.employee_id == employee.id,
        AssignmentCampaign.recipient_policy["onboarding_public"].as_boolean().is_(True),
        AssignmentCampaign.target_type == "course").limit(1))
    if row is None:
        return None
    snapshot = row.history_snapshot or {}
    try:
        expires = datetime.fromisoformat(snapshot["onboarding_knowledge_access_until"])
        article_id = uuid.UUID(snapshot["onboarding_knowledge_article_id"])
    except (KeyError, TypeError, ValueError):
        return None
    if expires <= datetime.now(timezone.utc):
        return None
    article = db.get(Article, article_id)
    if article is None or article.deleted_at is not None or article.workflow_status != "active":
        return None
    return article_id

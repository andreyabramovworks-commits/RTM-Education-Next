import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.db import SessionLocal
from app.main import app
from app.models import (Article, Assignment, AssignmentCampaign, BrowserSession,
                        Course, CourseItem, CourseSection, Employee, ItemCompletion)


def test_optional_course_needs_explicit_completion_after_article_view():
    assert SessionLocal is not None
    token = f"optional-course-{uuid.uuid4()}"
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        person = Employee(bitrix_id=1_800_000_000 + int(uuid.uuid4().hex[:5], 16),
                          first_name="Optional", last_name="Learner")
        db.add(person)
        db.flush()
        course = Course(title="Optional course", status="active", created_by=person.id)
        db.add(course)
        db.flush()
        section = CourseSection(course_id=course.id, title="Section", position=0)
        db.add(section)
        db.flush()
        article = Article(owner_course_id=course.id, title="Read this", summary="",
                          body={"type": "doc", "content": [{"type": "paragraph"}]}, created_by=person.id)
        db.add(article)
        db.flush()
        item = CourseItem(course_id=course.id, section_id=section.id, kind="article",
                          article_id=article.id, position=0, required=False)
        campaign = AssignmentCampaign(target_type="course", target_id=course.id, title="Optional campaign",
                                      status="active", due_mode="relative", due_days=7,
                                      created_by=person.id, launched_at=now)
        db.add_all([item, campaign])
        db.flush()
        assignment = Assignment(campaign_id=campaign.id, employee_id=person.id,
                                status="in_progress", assigned_at=now, started_at=now)
        db.add_all([assignment, BrowserSession(token_hash=token_hash, employee_id=person.id,
            expires_at=now + timedelta(hours=1))])
        db.commit()
        ids = assignment.id, item.id, campaign.id, article.id, section.id, course.id, person.id
    assignment_id, item_id, campaign_id, article_id, section_id, course_id, person_id = ids
    client = TestClient(app)
    headers = {"Cookie": f"rtm_next_session={token}"}
    try:
        path = f"/my/assignments/{assignment_id}"
        before = client.get(path, headers=headers).json()
        assert (before["progress_done"], before["progress_total"], before["status"]) == (0, 1, "in_progress")
        assert client.post(f"{path}/complete", headers=headers).status_code == 409
        viewed = client.post(f"{path}/items/{item_id}/view", headers=headers)
        assert viewed.status_code == 200, viewed.text
        assert viewed.json()["assignment_status"] == "in_progress"
        assert client.post(f"{path}/items/{item_id}/view", headers=headers).status_code == 200
        after = client.get(path, headers=headers).json()
        assert (after["progress_done"], after["progress_total"], after["status"]) == (1, 1, "in_progress")
        assert client.post(f"{path}/complete", headers=headers).json()["status"] == "completed"
        with SessionLocal() as db:
            rows = db.scalars(select(ItemCompletion).where(ItemCompletion.assignment_id == assignment_id)).all()
            assert len(rows) == 1 and rows[0].method == "view"
    finally:
        with SessionLocal() as db:
            db.execute(delete(ItemCompletion).where(ItemCompletion.assignment_id == assignment_id))
            db.execute(delete(Assignment).where(Assignment.id == assignment_id))
            db.execute(delete(AssignmentCampaign).where(AssignmentCampaign.id == campaign_id))
            db.execute(delete(CourseItem).where(CourseItem.id == item_id))
            db.execute(delete(Article).where(Article.id == article_id))
            db.execute(delete(CourseSection).where(CourseSection.id == section_id))
            db.execute(delete(Course).where(Course.id == course_id))
            db.execute(delete(BrowserSession).where(BrowserSession.token_hash == token_hash))
            db.execute(delete(Employee).where(Employee.id == person_id))
            db.commit()

import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.db import SessionLocal
from app.main import app
from app.models import (AnswerSubmission, Assignment, AssignmentCampaign, AttemptQuestion,
                        BrowserSession, Course, Employee, ReviewTask, TestAttempt,
                        TestCompletionReward, TestDefinition, TestQuestion)
from app.tests_learning import start_test_attempt


def test_expired_attempt_is_consumed_and_next_attempt_gets_new_snapshot():
    assert SessionLocal is not None
    now = datetime.now(timezone.utc)
    token = f"timeout-{uuid.uuid4()}"
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    with SessionLocal() as db:
        person = Employee(bitrix_id=1_900_000_000 + int(uuid.uuid4().hex[:5], 16),
                          first_name="Timeout", last_name="Learner")
        db.add(person)
        db.flush()
        course = Course(title="Timeout course", created_by=person.id)
        db.add(course)
        db.flush()
        test = TestDefinition(owner_course_id=course.id, title="Timeout test", max_attempts=2,
                              min_correct=0, created_by=person.id)
        db.add(test)
        db.flush()
        question = TestQuestion(test_id=test.id, position=0, kind="free_text", prompt="Explain")
        campaign = AssignmentCampaign(target_type="course_test", target_id=test.id,
                                      title="Timeout campaign", status="active", due_mode="relative",
                                      due_days=7, created_by=person.id, launched_at=now)
        db.add_all([question, campaign])
        db.flush()
        assignment = Assignment(campaign_id=campaign.id, employee_id=person.id,
                                status="in_progress", assigned_at=now, started_at=now)
        db.add_all([assignment, BrowserSession(token_hash=token_hash, employee_id=person.id,
                                                expires_at=now + timedelta(hours=1))])
        db.flush()
        old = TestAttempt(assignment_id=assignment.id, test_id=test.id, attempt_no=1,
                          status="in_progress", started_at=now - timedelta(minutes=3),
                          deadline_at=now - timedelta(minutes=1), min_correct_snapshot=0,
                          show_results_snapshot=True, reward_points_snapshot=0,
                          correction_days_snapshot=7)
        db.add(old)
        db.commit()
        ids = person.id, course.id, test.id, question.id, campaign.id, assignment.id, old.id
    person_id, course_id, test_id, question_id, campaign_id, assignment_id, old_id = ids
    try:
        with SessionLocal() as db:
            assignment = db.get(Assignment, assignment_id)
            test = db.get(TestDefinition, test_id)
            result = start_test_attempt(db, assignment, test, None)
            assert result["attempt_no"] == 2 and result["id"] != str(old_id)
            assert result["questions"][0]["prompt"] == "Explain"
            assert db.get(TestAttempt, old_id).status == "expired"
        answer = TestClient(app).post(f"/my/attempts/{result['id']}/submit",
            headers={"Cookie": f"rtm_next_session={token}"},
            json={"answers": {result["questions"][0]["id"]: {"text": "My answer"}}})
        assert answer.status_code == 200 and answer.json()["status"] == "pending_review"
        with SessionLocal() as db:
            assert db.scalar(select(ReviewTask).where(ReviewTask.attempt_id == uuid.UUID(result["id"])))
            assert not db.scalars(select(TestCompletionReward).where(
                TestCompletionReward.assignment_id == assignment_id)).all()
    finally:
        with SessionLocal() as db:
            attempts = db.scalars(select(TestAttempt).where(TestAttempt.assignment_id == assignment_id)).all()
            attempt_ids = [row.id for row in attempts]
            question_ids = db.scalars(select(AttemptQuestion.id).where(
                AttemptQuestion.attempt_id.in_(attempt_ids))).all()
            db.execute(delete(AnswerSubmission).where(AnswerSubmission.attempt_question_id.in_(question_ids)))
            db.execute(delete(ReviewTask).where(ReviewTask.attempt_id.in_(attempt_ids)))
            db.execute(delete(AttemptQuestion).where(AttemptQuestion.attempt_id.in_(attempt_ids)))
            db.execute(delete(TestAttempt).where(TestAttempt.assignment_id == assignment_id))
            db.execute(delete(Assignment).where(Assignment.id == assignment_id))
            db.execute(delete(AssignmentCampaign).where(AssignmentCampaign.id == campaign_id))
            db.execute(delete(TestQuestion).where(TestQuestion.id == question_id))
            db.execute(delete(TestDefinition).where(TestDefinition.id == test_id))
            db.execute(delete(Course).where(Course.id == course_id))
            db.execute(delete(BrowserSession).where(BrowserSession.token_hash == token_hash))
            db.execute(delete(Employee).where(Employee.id == person_id))
            db.commit()

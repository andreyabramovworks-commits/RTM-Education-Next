import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db import SessionLocal
from app.main import app
from app.media_watch import merge_range
from app.models import (Article, Assignment, AssignmentCampaign, BrowserSession, Course,
                        Employee, MediaAsset, MediaWatchProgress)


def test_watch_ranges_do_not_count_replays_or_unwatched_gaps():
    assert merge_range([[0, 5]], 2, 4) == [[0, 5]]
    assert merge_range([[0, 5]], 5, 7) == [[0, 7]]
    assert merge_range([[0, 5]], 5.2, 7) == [[0, 5], [5.2, 7]]
    assert merge_range([[0, 5], [5.2, 7]], 4, 6) == [[0, 7]]


def test_seek_does_not_confirm_required_video(monkeypatch):
    assert SessionLocal is not None
    marker = int(uuid.uuid4().hex[:6], 16)
    token = f"watch-{marker}"
    base = datetime(2026, 12, 4, 12, 0, tzinfo=timezone.utc)
    clock = [base]

    class Clock:
        @staticmethod
        def now(tz=None):
            return clock[0]

    monkeypatch.setattr("app.media_watch.datetime", Clock)
    with SessionLocal() as db:
        author = Employee(bitrix_id=1_200_000_000 + marker * 2, first_name="Watch", last_name="Author", local_role="editor")
        learner = Employee(bitrix_id=1_200_000_001 + marker * 2, first_name="Watch", last_name="Learner")
        db.add_all([author, learner]); db.flush()
        course = Course(title="Watch course", status="active", created_by=author.id)
        db.add(course); db.flush()
        asset = MediaAsset(kind="video", source_type="upload", original_filename="watch.mp4",
            mime_type="video/mp4", duration_seconds=10, created_by=author.id)
        db.add(asset); db.flush()
        article = Article(owner_course_id=course.id, title="Watch article", summary="",
            body={"type": "doc", "content": [{"type": "mediaEmbed", "attrs": {
                "assetId": str(asset.id), "completionMode": "watch", "watchThresholdPercent": 90}}]},
            created_by=author.id)
        db.add(article); db.flush()
        campaign = AssignmentCampaign(target_type="course_article", target_id=article.id,
            title="Watch campaign", status="active", created_by=author.id,
            due_mode="relative", due_days=7)
        db.add(campaign); db.flush()
        assignment = Assignment(campaign_id=campaign.id, employee_id=learner.id,
            status="not_started", assigned_at=base)
        db.add(assignment)
        db.add(BrowserSession(token_hash=hashlib.sha256(token.encode()).hexdigest(),
            employee_id=learner.id, expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.commit()
        ids = (author.id, learner.id, course.id, asset.id, article.id, campaign.id, assignment.id)
    author_id, learner_id, course_id, asset_id, article_id, campaign_id, assignment_id = ids
    client = TestClient(app)
    headers = {"Cookie": f"rtm_next_session={token}"}
    path = f"/my/assignments/{assignment_id}/media/{asset_id}/watch"
    try:
        assert client.get(path, headers=headers).json()["percent"] == 0
        assert client.post(f"/my/assignments/{assignment_id}/article/acknowledge", headers=headers).status_code == 409
        assert client.post(f"/my/assignments/{assignment_id}/start", headers=headers).status_code == 200
        assert client.post(path, headers=headers, json={"position_seconds": 0, "playing": True}).json()["percent"] == 0
        clock[0] += timedelta(seconds=5)
        assert client.post(path, headers=headers, json={"position_seconds": 5, "playing": True}).json()["percent"] == 50
        clock[0] += timedelta(milliseconds=100)
        assert client.post(path, headers=headers, json={"position_seconds": 9, "playing": False}).json()["percent"] == 50
        assert client.post(f"/my/assignments/{assignment_id}/article/acknowledge", headers=headers).status_code == 409
        clock[0] += timedelta(milliseconds=100)
        assert client.post(path, headers=headers, json={"position_seconds": 5, "playing": True}).json()["percent"] == 50
        clock[0] += timedelta(seconds=5)
        complete = client.post(path, headers=headers, json={"position_seconds": 10, "playing": False})
        assert complete.status_code == 200 and complete.json()["complete"] is True
        assert client.post(f"/my/assignments/{assignment_id}/article/acknowledge", headers=headers).status_code == 200
    finally:
        with SessionLocal() as db:
            db.execute(delete(MediaWatchProgress).where(MediaWatchProgress.assignment_id == assignment_id))
            db.execute(delete(Assignment).where(Assignment.id == assignment_id))
            db.execute(delete(AssignmentCampaign).where(AssignmentCampaign.id == campaign_id))
            db.execute(delete(Article).where(Article.id == article_id))
            db.execute(delete(MediaAsset).where(MediaAsset.id == asset_id))
            db.execute(delete(Course).where(Course.id == course_id))
            db.execute(delete(BrowserSession).where(BrowserSession.employee_id == learner_id))
            db.execute(delete(Employee).where(Employee.id.in_([author_id, learner_id])))
            db.commit()

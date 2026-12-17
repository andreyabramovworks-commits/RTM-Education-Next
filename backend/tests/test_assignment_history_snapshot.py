from datetime import datetime, timezone
from unittest.mock import MagicMock
import uuid

from app.campaigns import create_assignment
from app.models import AssignmentCampaign, Course, Employee


def test_assignment_freezes_identity_and_title_when_created():
    db = MagicMock()
    course = Course(id=uuid.uuid4(), title="Курс до редактирования")
    db.get.return_value = course
    db.scalars.return_value.all.return_value = []
    employee = Employee(id=uuid.uuid4(), bitrix_id=36, first_name="Анна", last_name="Иванова",
        position="Специалист", department_ids=[12], photo_url="https://example.test/photo.png")
    campaign = AssignmentCampaign(id=uuid.uuid4(), target_type="course", target_id=course.id,
        title="Первый запуск", due_mode="relative", due_days=5,
        notify_enabled=False, task_enabled=False)
    assigned_at = datetime(2026, 12, 17, 10, 0, tzinfo=timezone.utc)
    assignment = create_assignment(db, campaign, employee, assigned_at, {"type": "employee"})
    assert assignment.history_snapshot == {
        "target_title": "Курс до редактирования", "campaign_title": "Первый запуск",
        "employee_name": "Анна Иванова", "bitrix_id": 36, "position": "Специалист",
        "department_ids": [12], "photo_url": "https://example.test/photo.png",
        "assigned_at": assigned_at.isoformat(), "sections": [],
    }
    course.title = "Курс после редактирования"
    employee.last_name = "Петрова"
    assert assignment.history_snapshot["target_title"] == "Курс до редактирования"
    assert assignment.history_snapshot["employee_name"] == "Анна Иванова"

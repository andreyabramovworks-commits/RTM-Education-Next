"""Refresh only the public course's disposable example questions."""

from sqlalchemy import select

from app.db import SessionLocal
from app.models import AssignmentCampaign, Course, TestDefinition
from app.prepare_mobile_onboarding import replace_questions


def main() -> None:
    with SessionLocal.begin() as db:
        course = db.scalar(select(Course).join(
            AssignmentCampaign, AssignmentCampaign.target_id == Course.id
        ).where(AssignmentCampaign.recipient_policy["onboarding_public"].as_boolean().is_(True),
                AssignmentCampaign.target_type == "course",
                AssignmentCampaign.title == "Курс: как пользоваться РТМ Обучением"))
        if course is None:
            raise RuntimeError("Public onboarding course was not found")
        test = db.scalar(select(TestDefinition).where(TestDefinition.owner_course_id == course.id,
            TestDefinition.title == "Три простых вопроса"))
        if test is None:
            raise RuntimeError("Public onboarding test was not found")
        replace_questions(db, test, [
            ("single", "Какого цвета снег?", ["Белый", "Фиолетовый", "Зелёный", "Синий"], [0]),
            ("multiple", "Кто живёт в воде? Выберите два ответа.", ["Рыба", "Кошка", "Дельфин", "Собака"], [0, 2]),
            ("free_text", "Какого цвета обычно трава летом?", [], []),
        ], 2)
    print("Updated public onboarding course questions")


if __name__ == "__main__":
    main()

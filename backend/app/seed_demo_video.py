"""Create the approved phone walkthrough data after reset_demo_data.

Run once with --apply. Default mode checks prerequisites without writing.
"""

import argparse
import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select

from app.campaigns import create_assignment
from app.db import SessionLocal
from app.media import rutube_embed_url
from app.models import (Article, ArticleRevision, AssignmentCampaign, Course,
                        CourseItem, CourseSection, Employee, FolderArticle,
                        KnowledgeFolder, MediaAsset, TestDefinition, TestOption,
                        TestQuestion)


GOOGLE_ID = "1H0EzH_zuEFpGpdBskd-GZ5GIhfKrjmim0x2eOSZnGqQ"
RUTUBE_URL = "https://rutube.ru/video/0e3b0acc78d1e78e678d72fc3574c481/"


def text(value, marks=None):
    result = {"type": "text", "text": value}
    if marks:
        result["marks"] = [{"type": mark} for mark in marks]
    return result


def paragraph(*parts):
    return {"type": "paragraph", "content": [text(part) if isinstance(part, str) else part for part in parts]}


def heading(value):
    return {"type": "heading", "attrs": {"level": 2}, "content": [text(value)]}


def bullet(value):
    return {"type": "listItem", "content": [paragraph(value)]}


def table(rows):
    return {"type": "table", "content": [
        {"type": "tableRow", "content": [
            {"type": "tableHeader" if index == 0 else "tableCell",
             "content": [paragraph(value)]} for value in row]} for index, row in enumerate(rows)]}


def body(image_id, audio_id, rutube_id):
    return {"type": "doc", "content": [
        heading("Как пользоваться RTM Education"),
        paragraph("На телефоне откройте вкладку ", text("Обучение", ["bold"]),
                  ". В ней находятся ваши курсы и обновления документов."),
        {"type": "bulletList", "content": [
            bullet("Курсы: откройте назначение, изучите статью и пройдите тест."),
            bullet("Обновления: прочитайте редакцию и подтвердите ознакомление или пройдите тест."),
            bullet("База знаний: найдите доступную статью через папки или поиск."),
            bullet("Профиль: посмотрите прогресс, баллы и последние результаты.")]},
        heading("Что показывают материалы"),
        paragraph("Ниже — пример изображения, таблицы, документа Google, видео RUTUBE и аудио. "
                  "Все блоки открываются прямо в статье на телефоне."),
        {"type": "articleImage", "attrs": {"assetId": str(image_id), "alt": "Демонстрационное изображение"}},
        table([["Раздел", "Для чего нужен"], ["Обучение", "Назначенные курсы и обновления"],
               ["База знаний", "Поиск рабочих материалов"], ["Профиль", "Ваши результаты"]]),
        {"type": "google_document", "attrs": {"fileId": GOOGLE_ID,
            "sourceUrl": f"https://docs.google.com/document/d/{GOOGLE_ID}/edit", "snapshot": None}},
        {"type": "mediaEmbed", "attrs": {"assetId": str(rutube_id), "caption": "Пример работы в RTM",
            "playlistName": "", "completionMode": "button", "watchThresholdPercent": 90}},
        {"type": "mediaEmbed", "attrs": {"assetId": str(audio_id), "caption": "Аудиопример",
            "playlistName": "", "completionMode": "button", "watchThresholdPercent": 90}},
        heading("После чтения"),
        paragraph("Если видите кнопку «Ознакомился», нажмите её после чтения. "
                  "Если назначен тест, выберите ответы и отправьте попытку. Результат сохранится в профиле."),
    ]}


QUIZ = [
    ("Где находятся назначенные курсы?", ["В разделе «Обучение»", "В профиле", "В задачах Bitrix24"], [0]),
    ("Где искать доступную рабочую статью?", ["В Базе знаний", "В разделе «Звонки»", "В списке наград"], [0]),
    ("Что сделать после прочтения редакции с кнопкой подтверждения?",
     ["Нажать «Ознакомился»", "Удалить документ", "Создать курс"], [0]),
    ("Что может входить в статью?", ["Текст и таблица", "Видео и аудио", "Документ Google"], [0, 1, 2]),
]


def add_questions(db, test):
    for position, (prompt, options, correct) in enumerate(QUIZ):
        question = TestQuestion(test_id=test.id, position=position,
                                kind="multiple" if len(correct) > 1 else "single",
                                prompt=prompt, required=True)
        db.add(question)
        db.flush()
        for option_position, value in enumerate(options):
            db.add(TestOption(question_id=question.id, position=option_position,
                              text=value, correct=option_position in correct))


def seed(folder_id: uuid.UUID, apply: bool):
    if SessionLocal is None:
        raise RuntimeError("DATABASE_URL is not configured")
    with SessionLocal.begin() as db:
        folder = db.get(KnowledgeFolder, folder_id)
        actor = db.scalar(select(Employee).where(Employee.bitrix_id == 36))
        if folder is None or folder.title != "Проверка RTM Education Next" or actor is None or not actor.active:
            raise ValueError("Demo folder or Andrey Abramov is unavailable")
        existing = db.scalar(select(Course.id).limit(1))
        if existing is not None:
            raise ValueError("Courses must be reset before seeding")
        image = db.scalar(select(MediaAsset).where(MediaAsset.kind == "image", MediaAsset.source_type == "upload")
                          .order_by(MediaAsset.created_at.desc()))
        audio = db.scalar(select(MediaAsset).where(MediaAsset.kind == "audio", MediaAsset.source_type == "upload")
                          .order_by(MediaAsset.created_at.desc()))
        if image is None or audio is None:
            raise ValueError("A reusable image and audio asset are required")
        embed_url = rutube_embed_url(RUTUBE_URL)
        rutube = db.scalar(select(MediaAsset).where(MediaAsset.rutube_url == embed_url))
        if not apply:
            return {"folder": folder.title, "employee": actor.bitrix_id,
                    "image": image.original_filename, "audio": audio.original_filename,
                    "rutube_registered": rutube is not None}
        if rutube is None:
            rutube = MediaAsset(kind="video", source_type="rutube", original_filename="Пример работы в RTM",
                rutube_url=embed_url, created_by=actor.id)
            db.add(rutube)
            db.flush()
        content = body(image.id, audio.id, rutube.id)
        course = Course(title="Знакомство с RTM Education", description="Короткий курс для записи обучения на телефоне.",
                        mode="sequential", status="active", created_by=actor.id)
        db.add(course); db.flush()
        section = CourseSection(course_id=course.id, title="Начало работы", position=0)
        db.add(section); db.flush()
        course_article = Article(owner_course_id=course.id, title="Как пользоваться приложением",
                                 summary="Обучение, База знаний и профиль", body=content,
                                 workflow_status="active", created_by=actor.id)
        db.add(course_article); db.flush()
        db.add(CourseItem(course_id=course.id, section_id=section.id, kind="article",
                          article_id=course_article.id, position=0, required=True))
        course_test = TestDefinition(owner_course_id=course.id, title="Проверка: как пользоваться приложением",
            summary="Четыре вопроса по материалу курса", max_attempts=3, min_correct=3,
            show_results=True, reward_points=10, created_by=actor.id)
        db.add(course_test); db.flush()
        add_questions(db, course_test)
        db.add(CourseItem(course_id=course.id, section_id=section.id, kind="test",
                          test_id=course_test.id, position=1, required=True))
        article = Article(title="Обновление: работа с RTM Education", summary="Демонстрация двух способов подтверждения",
            body=content, workflow_status="active", created_by=actor.id)
        db.add(article); db.flush()
        db.add(FolderArticle(article_id=article.id, folder_id=folder.id))
        yesterday = date.today() - timedelta(days=1)
        first = ArticleRevision(article_id=article.id, revision_no=1, revision_date=yesterday,
            title="Редакция 1 — подтверждение чтения", description="Ознакомьтесь с навигацией приложения.",
            body_snapshot=content, published_at=datetime.now(timezone.utc))
        second = ArticleRevision(article_id=article.id, revision_no=2, revision_date=date.today(),
            title="Редакция 2 — проверка знаний", description="Изучите материал и пройдите тест.",
            body_snapshot=content, published_at=datetime.now(timezone.utc))
        db.add_all([first, second]); db.flush()
        revision_test = TestDefinition(article_revision_id=second.id, title="Тест по обновлению RTM Education",
            summary="Проверка ознакомления с редакцией", max_attempts=3, min_correct=3,
            show_results=True, reward_points=10, created_by=actor.id)
        db.add(revision_test); db.flush()
        add_questions(db, revision_test)
        campaigns = []
        for target_type, target_id, title in [
            ("course", course.id, "Курс: знакомство с RTM Education"),
            ("article_revision", first.id, "Ознакомление: подтверждение чтения"),
            ("article_revision", second.id, "Ознакомление: проверка знаний")]:
            campaign = AssignmentCampaign(target_type=target_type, target_id=target_id, title=title,
                status="active", recipient_policy={"employee_ids": [36], "selected_employee_ids": [36],
                    "department_ids": [], "include_subdepartments": False, "include_new_employees": False},
                reviewer_ids=[], due_mode="relative", due_days=14, notify_enabled=True, task_enabled=True,
                task_title=title, task_description="Откройте RTM Education на телефоне и пройдите назначение.",
                created_by=actor.id, launched_at=datetime.now(timezone.utc))
            db.add(campaign); db.flush()
            create_assignment(db, campaign, actor, datetime.now(timezone.utc),
                              {"type": "employee", "bitrix_id": 36, "department_ids": []})
            campaigns.append(str(campaign.id))
        return {"course": str(course.id), "article": str(article.id),
                "revisions": [str(first.id), str(second.id)], "campaigns": campaigns,
                "correct_answers": [correct for _, _, correct in QUIZ]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder-id", type=uuid.UUID, required=True)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    print(seed(args.folder_id, args.apply))

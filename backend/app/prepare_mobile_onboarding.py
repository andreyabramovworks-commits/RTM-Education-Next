"""Replace only the old phone-demo materials. Dry run unless --apply is given.

Media files must already be copied into the API container at /tmp/onboarding-{learning,knowledge,profile}.png
and /tmp/onboarding-video.mp4. Run after a verified database/media backup.
"""

import argparse
import shutil
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import delete, select

from app.db import SessionLocal
from app.models import (AnswerReview, AnswerSubmission, Article, ArticleRevision, Assignment,
    AssignmentAction, AssignmentCampaign, AttemptAllowance, AttemptQuestion, Course,
    CourseItem, CourseSection, FolderArticle, ItemCompletion, KnowledgeFolder,
    MediaAsset, MediaWatchProgress, ReviewAction, ReviewTask, RevisionAcknowledgement,
    TestAttempt, TestCompletionReward, TestDefinition, TestOption, TestQuestion)

MEDIA = Path('/media')
ASSETS = [('learning', '/tmp/onboarding-learning.png'),
          ('knowledge', '/tmp/onboarding-knowledge.png'),
          ('profile', '/tmp/onboarding-profile.png'),
          ('video', '/tmp/onboarding-video.mp4')]


def text(value, bold=False):
    node = {'type': 'text', 'text': value}
    if bold:
        node['marks'] = [{'type': 'bold'}]
    return node


def p(*parts):
    return {'type': 'paragraph', 'content': [text(part) if isinstance(part, str) else part for part in parts]}


def h(value):
    return {'type': 'heading', 'attrs': {'level': 2}, 'content': [text(value)]}


def image(asset_id, alt):
    return {'type': 'articleImage', 'attrs': {'assetId': str(asset_id), 'alt': alt}}


def article_body(ids):
    return {'type': 'doc', 'content': [
        p('В приложении три раздела. Начните с ', text('Обучения', True), ' — там вас ждут назначенные материалы.'),
        h('Обучение'),
        p(text('Курсы', True), ' помогают изучить что-то новое. Откройте курс, прочитайте статью и пройдите тест.'),
        p(text('Обновления', True), ' показывают изменения в документах, которые вы уже изучали. После чтения нажмите «Ознакомился» или пройдите тест — нужный способ указан в назначении.'),
        image(ids['learning'], 'Раздел «Обучение» на телефоне'),
        h('База знаний'),
        p('Здесь удобно искать документы, видео и рабочие инструменты для вашей должности. Откройте папку или используйте поиск.'),
        image(ids['knowledge'], 'Поиск материалов в Базе знаний'),
        h('Профиль'),
        p('В профиле сохраняются ваши результаты: завершённые назначения, обучение в работе и баллы за тесты.'),
        image(ids['profile'], 'Результаты в профиле'),
        h('Короткое видео'),
        p('Посмотрите, как эти действия выглядят на телефоне.'),
        {'type': 'mediaEmbed', 'attrs': {'assetId': str(ids['video']), 'caption': 'Как пользоваться РТМ Обучением',
            'playlistName': '', 'completionMode': 'button', 'watchThresholdPercent': 90}},
        p('Готово! Вернитесь к программе курса и попробуйте учебный тест. Свободный ответ проверит преподаватель, поэтому итог может появиться позже.'),
    ]}


def revision_body(number):
    if number == 1:
        return {'type': 'doc', 'content': [
            p('Это пример обновления документа, который вы уже изучали.'),
            h('Что изменилось'),
            p('Теперь в Базе знаний можно искать рабочие материалы через папки и строку поиска.'),
            p('Прочитайте изменение и нажмите «Ознакомился».'),
        ]}
    return {'type': 'doc', 'content': [
        p('Перед вами следующая редакция того же документа.'),
        h('Что изменилось'),
        p('Добавили короткую проверку знаний. После чтения подтвердите ознакомление и ответьте на один вопрос.'),
        p('Предыдущая редакция остаётся в истории документа, поэтому изменения можно сравнить.'),
    ]}


def replace_questions(db, test, definitions, min_correct):
    old_ids = list(db.scalars(select(TestQuestion.id).where(TestQuestion.test_id == test.id)))
    db.execute(delete(TestOption).where(TestOption.question_id.in_(old_ids)))
    db.execute(delete(TestQuestion).where(TestQuestion.test_id == test.id))
    test.title = 'Три простых вопроса' if test.owner_course_id else 'Проверка обновления'
    test.summary = 'Учебные вопросы без ограничения времени' if test.owner_course_id else 'Один простой вопрос о редакции'
    test.max_attempts = 30
    test.min_correct = min_correct
    test.reward_points = 0
    test.show_results = True
    for index, (kind, prompt, options, right) in enumerate(definitions):
        question = TestQuestion(test_id=test.id, position=index, kind=kind, prompt=prompt, required=True)
        db.add(question)
        db.flush()
        for option_index, option in enumerate(options):
            db.add(TestOption(question_id=question.id, position=option_index, text=option,
                              correct=option_index in right))


def reset_assignment(db, assignment):
    attempt_ids = list(db.scalars(select(TestAttempt.id).where(TestAttempt.assignment_id == assignment.id)))
    question_ids = list(db.scalars(select(AttemptQuestion.id).where(AttemptQuestion.attempt_id.in_(attempt_ids))))
    submission_ids = list(db.scalars(select(AnswerSubmission.id).where(AnswerSubmission.attempt_question_id.in_(question_ids))))
    review_ids = list(db.scalars(select(ReviewTask.id).where(ReviewTask.attempt_id.in_(attempt_ids))))
    db.execute(delete(ReviewAction).where(ReviewAction.review_task_id.in_(review_ids)))
    db.execute(delete(AnswerReview).where(AnswerReview.submission_id.in_(submission_ids)))
    db.execute(delete(ReviewTask).where(ReviewTask.id.in_(review_ids)))
    db.execute(delete(AnswerSubmission).where(AnswerSubmission.id.in_(submission_ids)))
    db.execute(delete(AttemptQuestion).where(AttemptQuestion.id.in_(question_ids)))
    db.execute(delete(TestCompletionReward).where(TestCompletionReward.assignment_id == assignment.id))
    db.execute(delete(TestAttempt).where(TestAttempt.id.in_(attempt_ids)))
    for model in (AttemptAllowance, ItemCompletion, RevisionAcknowledgement, MediaWatchProgress, AssignmentAction):
        db.execute(delete(model).where(model.assignment_id == assignment.id))
    assignment.status = 'not_started'
    assignment.started_at = None
    assignment.completed_at = None
    assignment.assigned_at = datetime.now(timezone.utc)
    assignment.due_at = datetime.now(timezone.utc) + timedelta(days=30)


def prepare(apply=False):
    with SessionLocal.begin() as db:
        course = db.scalar(select(Course).where(Course.title == 'Знакомство с RTM Education'))
        article = db.scalar(select(Article).where(Article.title == 'Обновление: работа с RTM Education'))
        if not course or not article:
            raise RuntimeError('Expected old demonstration course and article were not found; no changes made')
        revisions = list(db.scalars(select(ArticleRevision).where(ArticleRevision.article_id == article.id).order_by(ArticleRevision.revision_no)))
        course_test = db.scalar(select(TestDefinition).where(TestDefinition.owner_course_id == course.id))
        revision_test = db.scalar(select(TestDefinition).where(TestDefinition.article_revision_id == revisions[-1].id)) if len(revisions) == 2 else None
        course_article = db.scalar(select(Article).where(Article.owner_course_id == course.id))
        campaigns = list(db.scalars(select(AssignmentCampaign).where(
            ((AssignmentCampaign.target_type == 'course') & (AssignmentCampaign.target_id == course.id)) |
            ((AssignmentCampaign.target_type == 'article_revision') &
             (AssignmentCampaign.target_id.in_([row.id for row in revisions]))))))
        if not (course_test and revision_test and course_article and len(revisions) == 2 and len(campaigns) == 3):
            raise RuntimeError('Demo relationships differ from the reviewed structure; no changes made')
        folder_id = db.scalar(select(FolderArticle.folder_id).where(FolderArticle.article_id == article.id))
        folder = db.get(KnowledgeFolder, folder_id) if folder_id else None
        if not folder or folder.title != 'Проверка RTM Education Next':
            raise RuntimeError('Demo article is outside the approved folder')
        plan = {'course': str(course.id), 'article': str(article.id), 'assignments':
                sum(db.query(Assignment).filter(Assignment.campaign_id == campaign.id).count() for campaign in campaigns),
                'media': [name for name, _ in ASSETS]}
        if not apply:
            return plan
        for _, source in ASSETS:
            if not Path(source).is_file():
                raise RuntimeError(f'Missing prepared media: {source}')
        ids = {}
        copied = []
        try:
            for name, source in ASSETS:
                media_id = uuid.uuid4()
                target = MEDIA / str(media_id)
                shutil.copyfile(source, target)
                copied.append(target)
                is_video = name == 'video'
                asset = MediaAsset(id=media_id, kind='video' if is_video else 'image', source_type='upload',
                    original_filename='Как пользоваться РТМ Обучением.mp4' if is_video else f'Экран {name}.png',
                    mime_type='video/mp4' if is_video else 'image/png', byte_length=target.stat().st_size,
                    storage_path=str(target), created_by=course.created_by)
                db.add(asset)
                ids[name] = media_id
            course.title = 'Как пользоваться РТМ Обучением'
            course.description = 'Короткое знакомство с приложением на телефоне.'
            course.mode = 'sequential'
            course_article.title = 'Три раздела приложения'
            course_article.summary = 'Где найти обучение, материалы и результаты'
            course_article.body = article_body(ids)
            course_article.row_version += 1
            article.title = 'Как работать с обновлениями документов'
            article.summary = 'Две учебные редакции: подтверждение кнопкой и тестом'
            article.body = revision_body(2)
            article.row_version += 1
            revisions[0].title = 'Редакция 1 · поиск материалов'
            revisions[0].description = 'Что изменилось: добавлен поиск рабочих материалов. Прочитайте и нажмите «Ознакомился».'
            revisions[0].body_snapshot = revision_body(1)
            revisions[1].title = 'Редакция 2 · проверка знаний'
            revisions[1].description = 'Что изменилось: добавлен короткий тест. После чтения подтвердите ознакомление и ответьте на вопрос.'
            revisions[1].body_snapshot = revision_body(2)
            for campaign in campaigns:
                if campaign.target_type == 'course':
                    campaign.title = 'Курс: как пользоваться РТМ Обучением'
                elif campaign.target_id == revisions[0].id:
                    campaign.title = 'Обновление 1: подтверждение чтения'
                else:
                    campaign.title = 'Обновление 2: короткий тест'
                campaign.task_title = campaign.title
                campaign.reviewer_ids = [36]
                for assignment in db.scalars(select(Assignment).where(Assignment.campaign_id == campaign.id)):
                    reset_assignment(db, assignment)
                    snapshot = dict(assignment.history_snapshot or {})
                    snapshot['target_title'] = course.title if campaign.target_type == 'course' else article.title
                    assignment.history_snapshot = snapshot
            replace_questions(db, course_test, [
                ('single', 'Какого цвета снег?', ['Белый', 'Фиолетовый', 'Зелёный', 'Синий'], [0]),
                ('multiple', 'Что можно найти в Базе знаний?', ['Документы', 'Видео', 'Рабочие инструменты', 'Личные переписки'], [0, 1, 2]),
                ('free_text', 'Где бы вы искали рабочий документ?', [], []),
            ], 2)
            replace_questions(db, revision_test, [
                ('single', 'Где написано, что изменилось в редакции?', ['В описании обновления', 'В списке звонков', 'В настройках профиля'], [0]),
            ], 1)
            plan['created_media_ids'] = {key: str(value) for key, value in ids.items()}
            return plan
        except Exception:
            for target in copied:
                target.unlink(missing_ok=True)
            raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    print(prepare(args.apply))

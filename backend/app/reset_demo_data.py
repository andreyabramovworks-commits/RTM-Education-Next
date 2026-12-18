"""One-off, reviewed demo reset. Run only after a verified production backup.

Usage: python -m app.reset_demo_data --folder-id UUID [--apply]
The default mode prints a plan and rolls the transaction back.
"""

import argparse
import uuid

from sqlalchemy import delete, func, select, update

from app.db import SessionLocal
from app.models import (
    AnswerReview, AnswerSubmission, Article, ArticleRevision, Assignment,
    AssignmentAction, AssignmentCampaign, AttemptAllowance, AttemptQuestion,
    Course, CourseItem, CourseSection, FolderArticle, ItemCompletion,
    KnowledgeFolder, KnowledgeGrant, MediaWatchProgress, OutboxJob,
    ReviewAction, ReviewTask, RevisionAcknowledgement, TestAttempt,
    TestCompletionReward, TestDefinition, TestOption, TestQuestion,
)


def reset(folder_id: uuid.UUID, apply: bool) -> dict[str, int]:
    if SessionLocal is None:
        raise RuntimeError("DATABASE_URL is not configured")
    counts: dict[str, int] = {}
    with SessionLocal.begin() as db:
        folder = db.get(KnowledgeFolder, folder_id)
        if folder is None or folder.title != "Проверка RTM Education Next":
            raise ValueError("Expected the approved demo folder")
        article_ids = set(db.scalars(select(FolderArticle.article_id).where(FolderArticle.folder_id == folder_id)))
        course_article_ids = set(db.scalars(select(Article.id).where(Article.owner_course_id.is_not(None))))
        deleted_article_ids = article_ids | course_article_ids
        revision_ids = set(db.scalars(select(ArticleRevision.id).where(ArticleRevision.article_id.in_(deleted_article_ids))))
        test_ids = set(db.scalars(select(TestDefinition.id).where(
            TestDefinition.owner_course_id.is_not(None) |
            TestDefinition.article_revision_id.in_(revision_ids) |
            TestDefinition.draft_article_id.in_(article_ids))))
        question_ids = set(db.scalars(select(TestQuestion.id).where(TestQuestion.test_id.in_(test_ids))))
        assignment_ids = set(db.scalars(select(Assignment.id)))

        def remove(model, predicate=None):
            stmt = delete(model)
            if predicate is not None:
                stmt = stmt.where(predicate)
            counts[model.__tablename__] = db.execute(stmt).rowcount

        remove(ReviewAction)
        remove(AnswerReview)
        remove(ReviewTask)
        remove(AnswerSubmission)
        remove(AttemptQuestion)
        remove(TestCompletionReward)
        remove(TestAttempt)
        remove(AttemptAllowance)
        remove(ItemCompletion)
        remove(RevisionAcknowledgement)
        remove(MediaWatchProgress)
        remove(AssignmentAction)
        remove(Assignment)
        remove(OutboxJob, OutboxJob.payload["assignment_id"].astext.in_([str(value) for value in assignment_ids]))
        remove(AssignmentCampaign)
        remove(CourseItem)
        remove(CourseSection)
        remove(TestOption, TestOption.question_id.in_(question_ids))
        remove(TestQuestion, TestQuestion.test_id.in_(test_ids))
        remove(TestDefinition, TestDefinition.id.in_(test_ids))
        remove(KnowledgeGrant, KnowledgeGrant.target_id.in_(article_ids))
        remove(FolderArticle, FolderArticle.article_id.in_(article_ids))
        db.execute(update(Article).where(Article.copied_from_article_id.in_(deleted_article_ids))
                   .values(copied_from_article_id=None))
        remove(ArticleRevision, ArticleRevision.article_id.in_(deleted_article_ids))
        remove(Article, Article.id.in_(deleted_article_ids))
        remove(Course)
        if not apply:
            db.rollback()
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder-id", type=uuid.UUID, required=True)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    print({"mode": "apply" if args.apply else "dry-run", "deleted": reset(args.folder_id, args.apply)})

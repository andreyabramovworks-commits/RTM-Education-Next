"""Allow an unpublished article test to belong to a draft article.

Revision ID: 0028_draft_test_owner_constraint
Revises: 0027_revision_test_drafts
"""
from alembic import op

revision = "0028_draft_test_owner_constraint"
down_revision = "0027_revision_test_drafts"
branch_labels = None
depends_on = None


def upgrade():
    op.drop_constraint("ck_test_owner", "test_definitions", schema="content", type_="check")
    op.create_check_constraint(
        "ck_test_owner", "test_definitions",
        "(owner_course_id IS NOT NULL)::int + "
        "(article_revision_id IS NOT NULL)::int + "
        "(draft_article_id IS NOT NULL)::int = 1",
        schema="content",
    )


def downgrade():
    connection = op.get_bind()
    if connection.exec_driver_sql(
        "SELECT EXISTS (SELECT 1 FROM content.test_definitions WHERE draft_article_id IS NOT NULL)"
    ).scalar():
        raise RuntimeError("Publish or remove draft article tests before downgrading")
    op.drop_constraint("ck_test_owner", "test_definitions", schema="content", type_="check")
    op.create_check_constraint(
        "ck_test_owner", "test_definitions",
        "(owner_course_id IS NOT NULL) <> (article_revision_id IS NOT NULL)",
        schema="content",
    )

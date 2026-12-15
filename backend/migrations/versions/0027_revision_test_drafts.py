"""Allow private test drafts attached to knowledge articles.

Revision ID: 0027_revision_test_drafts
Revises: 0026_revision_title
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0027_revision_test_drafts"
down_revision = "0026_revision_title"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("test_definitions", sa.Column("draft_article_id", postgresql.UUID(as_uuid=True), nullable=True), schema="content")
    op.create_foreign_key("fk_test_definitions_draft_article", "test_definitions", "articles",
                          ["draft_article_id"], ["id"], source_schema="content", referent_schema="content")
    op.create_index("ix_test_definitions_draft_article", "test_definitions", ["draft_article_id"], schema="content")


def downgrade():
    op.drop_index("ix_test_definitions_draft_article", table_name="test_definitions", schema="content")
    op.drop_constraint("fk_test_definitions_draft_article", "test_definitions", schema="content", type_="foreignkey")
    op.drop_column("test_definitions", "draft_article_id", schema="content")

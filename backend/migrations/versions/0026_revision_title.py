"""Add optional display title to knowledge article revisions.

Revision ID: 0026_revision_title
Revises: 0025_knowledge_folder_order
"""

from alembic import op
import sqlalchemy as sa

revision = "0026_revision_title"
down_revision = "0025_knowledge_folder_order"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("article_revisions", sa.Column("title", sa.String(length=240), nullable=True), schema="content")


def downgrade():
    op.drop_column("article_revisions", "title", schema="content")

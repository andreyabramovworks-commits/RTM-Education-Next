"""Mark video-first knowledge articles.

Revision ID: 0035_video_articles
Revises: 0034_department_head
"""

from alembic import op
import sqlalchemy as sa

revision = "0035_video_articles"
down_revision = "0034_department_head"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("articles", sa.Column("is_video", sa.Boolean(), nullable=False, server_default=sa.false()), schema="content")
    op.create_index("ix_articles_is_video", "articles", ["is_video"], schema="content")


def downgrade():
    op.drop_index("ix_articles_is_video", table_name="articles", schema="content")
    op.drop_column("articles", "is_video", schema="content")

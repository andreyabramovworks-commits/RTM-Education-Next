"""Keep knowledge objects recoverable without deleting revisions or results.

Revision ID: 0023_knowledge_trash
Revises: 0022_catalog_import_run
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0023_knowledge_trash"
down_revision = "0022_catalog_import_run"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("knowledge_folders", sa.Column("deleted_at", sa.DateTime(timezone=True)), schema="knowledge")
    op.add_column("knowledge_folders", sa.Column("deleted_by", postgresql.UUID(as_uuid=True)), schema="knowledge")
    op.add_column("articles", sa.Column("deleted_at", sa.DateTime(timezone=True)), schema="content")
    op.add_column("articles", sa.Column("deleted_by", postgresql.UUID(as_uuid=True)), schema="content")


def downgrade():
    op.drop_column("articles", "deleted_by", schema="content")
    op.drop_column("articles", "deleted_at", schema="content")
    op.drop_column("knowledge_folders", "deleted_by", schema="knowledge")
    op.drop_column("knowledge_folders", "deleted_at", schema="knowledge")

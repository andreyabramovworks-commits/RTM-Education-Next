"""Persist the display order of sibling knowledge folders.

Revision ID: 0025_knowledge_folder_order
Revises: 0024_revoke_stale_bitrix_admin
"""

from alembic import op
import sqlalchemy as sa

revision = "0025_knowledge_folder_order"
down_revision = "0024_revoke_stale_bitrix_admin"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("knowledge_folders", sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"), schema="knowledge")
    op.execute(sa.text("""
        WITH numbered AS (
            SELECT id, row_number() OVER (PARTITION BY parent_id ORDER BY title, id) AS position
            FROM knowledge.knowledge_folders
        )
        UPDATE knowledge.knowledge_folders AS folder
        SET sort_order = numbered.position
        FROM numbered WHERE numbered.id = folder.id
    """))
    op.alter_column("knowledge_folders", "sort_order", server_default=None, schema="knowledge")


def downgrade():
    op.drop_column("knowledge_folders", "sort_order", schema="knowledge")

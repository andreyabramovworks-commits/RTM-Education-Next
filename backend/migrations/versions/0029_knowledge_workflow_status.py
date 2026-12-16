"""Add editorial workflow status to knowledge folders and articles.

Revision ID: 0029_knowledge_workflow_status
Revises: 0028_draft_test_owner_constraint
"""

import sqlalchemy as sa
from alembic import op

revision = "0029_knowledge_workflow_status"
down_revision = "0028_draft_test_owner_constraint"
branch_labels = None
depends_on = None

STATUSES = "'planned','draft','development','approval','test_development','test_approval','ready','active','inactive','rework'"


def upgrade():
    for table, schema in (("knowledge_folders", "knowledge"), ("articles", "content")):
        op.add_column(table, sa.Column("workflow_status", sa.String(32), nullable=False,
                                       server_default="active"), schema=schema)
        op.create_check_constraint(f"ck_{table}_workflow_status", table,
                                   f"workflow_status IN ({STATUSES})", schema=schema)
        op.alter_column(table, "workflow_status", server_default="draft", schema=schema)


def downgrade():
    for table, schema in (("articles", "content"), ("knowledge_folders", "knowledge")):
        op.drop_constraint(f"ck_{table}_workflow_status", table, schema=schema, type_="check")
        op.drop_column(table, "workflow_status", schema=schema)

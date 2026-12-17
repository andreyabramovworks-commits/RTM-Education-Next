"""Freeze assignment identity and course composition for historical statistics."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0030_assignment_history_snapshot"
down_revision = "0029_knowledge_workflow_status"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("assignments", sa.Column("history_snapshot", JSONB, nullable=False,
        server_default=sa.text("'{}'::jsonb")), schema="learning")
    op.alter_column("assignments", "history_snapshot", server_default=None, schema="learning")


def downgrade():
    op.drop_column("assignments", "history_snapshot", schema="learning")

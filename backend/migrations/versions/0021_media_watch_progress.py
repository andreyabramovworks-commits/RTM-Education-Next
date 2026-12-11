"""Track verified playback intervals for assigned server videos.

Revision ID: 0021_media_watch_progress
Revises: 0020_employee_profile
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0021_media_watch_progress"
down_revision = "0020_employee_profile"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("media_assets", sa.Column("duration_seconds", sa.Float()), schema="content")
    op.create_table(
        "media_watch_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("assignment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("learning.assignments.id"), nullable=False),
        sa.Column("asset_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("content.media_assets.id"), nullable=False),
        sa.Column("employee_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("identity.employees.id"), nullable=False),
        sa.Column("covered_ranges", postgresql.JSONB(), nullable=False),
        sa.Column("last_position", sa.Float()),
        sa.Column("last_seen_at", sa.DateTime(timezone=True)),
        sa.Column("was_playing", sa.Boolean(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        sa.UniqueConstraint("assignment_id", "asset_id"),
        schema="learning",
    )


def downgrade():
    op.drop_table("media_watch_progress", schema="learning")
    op.drop_column("media_assets", "duration_seconds", schema="content")

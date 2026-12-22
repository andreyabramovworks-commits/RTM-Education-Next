"""Remember whether a staff member has opened the mobile guide.

Revision ID: 0033_employee_onboarding_seen
Revises: 0032_media_body_indexes
"""

from alembic import op
import sqlalchemy as sa

revision = "0033_employee_onboarding_seen"
down_revision = "0032_media_body_indexes"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("employees", sa.Column("onboarding_seen_at", sa.DateTime(timezone=True), nullable=True), schema="identity")


def downgrade():
    op.drop_column("employees", "onboarding_seen_at", schema="identity")

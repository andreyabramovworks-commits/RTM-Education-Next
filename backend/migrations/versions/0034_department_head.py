"""Keep the Bitrix department head for access previews.

Revision ID: 0034_department_head
Revises: 0033_employee_onboarding_seen
"""

from alembic import op
import sqlalchemy as sa

revision = "0034_department_head"
down_revision = "0033_employee_onboarding_seen"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("departments", sa.Column("head_bitrix_id", sa.Integer(), nullable=True), schema="identity")


def downgrade():
    op.drop_column("departments", "head_bitrix_id", schema="identity")

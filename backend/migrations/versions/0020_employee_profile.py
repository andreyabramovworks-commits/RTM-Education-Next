"""Store Bitrix position and portal photo for review cards.

Revision ID: 0020_employee_profile
Revises: 0019_revision_soft_delete
"""
from alembic import op
import sqlalchemy as sa

revision = "0020_employee_profile"
down_revision = "0019_revision_soft_delete"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("employees", sa.Column("position", sa.String(length=240)), schema="identity")
    op.add_column("employees", sa.Column("photo_url", sa.String(length=1000)), schema="identity")


def downgrade():
    op.drop_column("employees", "photo_url", schema="identity")
    op.drop_column("employees", "position", schema="identity")

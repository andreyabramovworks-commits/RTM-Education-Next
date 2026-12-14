"""Clear the cached Bitrix admin role after ID 116 lost portal admin rights.

Revision ID: 0024_revoke_stale_bitrix_admin
Revises: 0023_knowledge_trash
"""

from alembic import op
import sqlalchemy as sa

revision = "0024_revoke_stale_bitrix_admin"
down_revision = "0023_knowledge_trash"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(sa.text("UPDATE identity.employees SET bitrix_admin = false WHERE bitrix_id = 116 AND local_role = 'employee'"))


def downgrade():
    # An old external permission must never be restored by a schema rollback.
    pass

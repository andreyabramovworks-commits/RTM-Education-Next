"""Indexes for assignment delivery, course content and employee search.

Revision ID: 0031_audit_indexes
Revises: 0030_assignment_history_snapshot
"""

from alembic import op

revision = "0031_audit_indexes"
down_revision = "0030_assignment_history_snapshot"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    with op.get_context().autocommit_block():
        op.execute("CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_outbox_assignment_payload ON integration.outbox_jobs ((payload->>'assignment_id'))")
        op.execute("CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_articles_owner_course ON content.articles (owner_course_id)")
        op.execute("CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_campaign_target ON learning.assignment_campaigns (target_type, target_id)")
        op.execute("CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_attempt_allowances_assignment_item ON learning.attempt_allowances (assignment_id, course_item_id)")
        op.execute("CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_employees_last_name_trgm ON identity.employees USING gin (last_name gin_trgm_ops)")


def downgrade():
    with op.get_context().autocommit_block():
        op.execute("DROP INDEX CONCURRENTLY IF EXISTS identity.ix_employees_last_name_trgm")
        op.execute("DROP INDEX CONCURRENTLY IF EXISTS learning.ix_attempt_allowances_assignment_item")
        op.execute("DROP INDEX CONCURRENTLY IF EXISTS learning.ix_campaign_target")
        op.execute("DROP INDEX CONCURRENTLY IF EXISTS content.ix_articles_owner_course")
        op.execute("DROP INDEX CONCURRENTLY IF EXISTS integration.ix_outbox_assignment_payload")

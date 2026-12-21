"""Index nested media references in article and revision bodies.

Revision ID: 0032_media_body_indexes
Revises: 0031_audit_indexes
"""

from alembic import op

revision = "0032_media_body_indexes"
down_revision = "0031_audit_indexes"
branch_labels = None
depends_on = None


def upgrade():
    with op.get_context().autocommit_block():
        op.execute("CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_articles_body_media ON content.articles USING gin (body jsonb_path_ops)")
        op.execute("CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_revisions_body_media ON content.article_revisions USING gin (body_snapshot jsonb_path_ops)")


def downgrade():
    with op.get_context().autocommit_block():
        op.execute("DROP INDEX CONCURRENTLY IF EXISTS content.ix_revisions_body_media")
        op.execute("DROP INDEX CONCURRENTLY IF EXISTS content.ix_articles_body_media")

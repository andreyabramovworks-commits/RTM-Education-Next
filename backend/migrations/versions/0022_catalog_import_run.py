"""Remember the one-time catalog import, including installations imported before this marker existed.

Revision ID: 0022_catalog_import_run
Revises: 0021_media_watch_progress
"""

import uuid

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0022_catalog_import_run"
down_revision = "0021_media_watch_progress"
branch_labels = None
depends_on = None

SHEET_ID = "1NyZ3tC82_iWDsh3Y8UMtcpM5HXa6Ge13bBjI7UJ_7Xw"
NAMESPACE = uuid.UUID("13bdde43-076b-48d8-b2e5-c7d188462a80")


def upgrade():
    op.create_table(
        "catalog_import_runs",
        sa.Column("source_id", sa.String(160), primary_key=True),
        sa.Column("imported_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("folder_count", sa.Integer(), nullable=False),
        sa.Column("article_count", sa.Integer(), nullable=False),
        schema="content",
    )
    connection = op.get_bind()
    possible_articles = [uuid.uuid5(NAMESPACE, f"{SHEET_ID}:article:{row}") for row in range(2, 601)]
    possible_folders = [uuid.uuid5(NAMESPACE, f"{SHEET_ID}:folder:{row}") for row in range(2, 601)]
    article_count = connection.execute(sa.text(
        "SELECT count(*) FROM content.articles WHERE id = ANY(:ids)"
    ).bindparams(sa.bindparam("ids", type_=postgresql.ARRAY(postgresql.UUID(as_uuid=True)))),
        {"ids": possible_articles}).scalar_one()
    if article_count:
        folder_count = connection.execute(sa.text(
            "SELECT count(*) FROM knowledge.knowledge_folders WHERE id = ANY(:ids)"
        ).bindparams(sa.bindparam("ids", type_=postgresql.ARRAY(postgresql.UUID(as_uuid=True)))),
            {"ids": possible_folders}).scalar_one()
        connection.execute(sa.text(
            "INSERT INTO content.catalog_import_runs (source_id, imported_at, folder_count, article_count) "
            "VALUES (:source_id, now(), :folders, :articles)"
        ), {"source_id": SHEET_ID, "folders": folder_count, "articles": article_count})


def downgrade():
    op.drop_table("catalog_import_runs", schema="content")

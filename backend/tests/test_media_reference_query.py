import uuid

from sqlalchemy import literal, select
from sqlalchemy.dialects.postgresql import JSONB

from app.db import SessionLocal
from app.media import references_asset


def test_nested_media_reference_query_matches_only_the_requested_asset():
    asset_id = uuid.uuid4()
    other_id = uuid.uuid4()
    body = {"type": "doc", "content": [{"type": "mediaEmbed", "attrs": {"assetId": str(asset_id)}}]}
    with SessionLocal() as db:
        document = literal(body, type_=JSONB)
        assert db.scalar(select(references_asset(document, asset_id))) is True
        assert db.scalar(select(references_asset(document, other_id))) is False

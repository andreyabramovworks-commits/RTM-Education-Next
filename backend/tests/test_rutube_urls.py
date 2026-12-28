import uuid
import pytest

from app.media import media_thumbnail, rutube_embed_url, rutube_thumbnail
from app.models import MediaAsset


def test_private_rutube_link_keeps_access_key_in_embed():
    assert rutube_embed_url(
        "https://rutube.ru/video/private/aabbccddeeff00112233445566778899/?p=sampleKey123456789"
    ) == "https://rutube.ru/play/embed/aabbccddeeff00112233445566778899/?p=sampleKey123456789"


@pytest.mark.parametrize("url", [
    "https://rutube.ru/video/private/aabbccddeeff00112233445566778899/",
    "https://rutube.ru/video/private/aabbccddeeff00112233445566778899/?p=",
    "https://rutube.ru/video/private/aabbccddeeff00112233445566778899/?p=abcdefgh&next=evil",
    "https://evil.example/video/private/aabbccddeeff00112233445566778899/?p=abcdefgh",
    "https://rutube.ru/video/aabbccddeeff00112233445566778899/?redirect=evil",
])
def test_rejects_invalid_private_links(url):
    with pytest.raises(ValueError):
        rutube_embed_url(url)


def test_thumbnail_prefers_fresh_video_metadata(monkeypatch):
    calls = []

    class Response:
        def raise_for_status(self):
            return None

        def json(self):
            return {"thumbnail_url": "https://pic.rtbcdn.ru/video/cover.jpg"}

    def fake_get(url, *, params, headers, timeout):
        calls.append((url, params, headers))
        return Response()

    monkeypatch.setattr("app.media.requests.get", fake_get)
    cover = rutube_thumbnail("https://rutube.ru/play/embed/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/?p=sampleKey123456789")
    assert cover == "https://pic.rtbcdn.ru/video/cover.jpg"
    assert calls[0][0] == "https://rutube.ru/api/video/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/"
    assert calls[0][1]["p"] == "sampleKey123456789"
    assert isinstance(calls[0][1]["_"], int)
    assert calls[0][2]["Cache-Control"] == "no-cache"


def test_thumbnail_falls_back_to_player_metadata(monkeypatch):
    calls = []
    class Response:
        def __init__(self, status):
            self.status = status
        def raise_for_status(self):
            if self.status != 200:
                import requests
                raise requests.HTTPError("unavailable")
        def json(self):
            return {"thumbnail_url": "https://pic.rtbcdn.ru/video/cover.jpg"}
    def fake_get(url, **kwargs):
        calls.append(url)
        return Response(403 if "/api/video/" in url else 200)
    monkeypatch.setattr("app.media.requests.get", fake_get)
    assert rutube_thumbnail("https://rutube.ru/play/embed/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/") == "https://pic.rtbcdn.ru/video/cover.jpg"
    assert "/api/video/" in calls[0]
    assert "/api/play/options/" in calls[1]


def test_thumbnail_is_served_from_app_for_an_authorized_reader(monkeypatch):
    asset = MediaAsset(id=uuid.uuid4(), kind="video", source_type="rutube",
                       rutube_url="https://rutube.ru/play/embed/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/")
    class Db:
        def get(self, model, key):
            return asset if key == asset.id else None
    class Image:
        headers = {"Content-Type": "image/jpeg"}
        def raise_for_status(self):
            pass
        def iter_content(self, size):
            yield b"\xff\xd8\xffcover"
        def close(self):
            pass
    monkeypatch.setattr("app.media.can_read_asset", lambda *args: True)
    monkeypatch.setattr("app.media.rutube_thumbnail", lambda url: "https://pic.rtbcdn.ru/video/cover.jpg")
    monkeypatch.setattr("app.media.requests.get", lambda *args, **kwargs: Image())
    response = media_thumbnail(asset.id, db=Db(), employee=object())
    assert response.body == b"\xff\xd8\xffcover"
    assert response.media_type == "image/jpeg"
    assert response.headers["cache-control"] == "private, no-store"

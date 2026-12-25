import pytest

from app.media import rutube_embed_url, rutube_thumbnail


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


def test_thumbnail_uses_player_metadata_when_video_api_is_blocked(monkeypatch):
    calls = []

    class Response:
        def raise_for_status(self):
            return None

        def json(self):
            return {"thumbnail_url": "https://pic.rtbcdn.ru/video/cover.jpg"}

    def fake_get(url, *, params, timeout):
        calls.append((url, params))
        return Response()

    monkeypatch.setattr("app.media.requests.get", fake_get)
    cover = rutube_thumbnail("https://rutube.ru/play/embed/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/?p=sampleKey123456789")
    assert cover == "https://pic.rtbcdn.ru/video/cover.jpg"
    assert calls == [("https://rutube.ru/api/play/options/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/", {"p": "sampleKey123456789"})]

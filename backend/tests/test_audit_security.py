import json

from fastapi.testclient import TestClient

from app import auth
from app.main import app


def test_install_cannot_be_taken_over(tmp_path, monkeypatch):
    monkeypatch.setattr(auth, "AUTH_FILE", tmp_path / "bitrix-auth.json")
    monkeypatch.setattr(auth, "CLIENT_ID", "test-app")
    monkeypatch.setattr(auth, "call", lambda method, token: (
        {"CODE": "test-app"} if method == "app.info" else {"ADMIN": token == "admin"}))
    client = TestClient(app)
    payload = {"event": "ONAPPINSTALL", "auth[access_token]": "admin",
        "auth[refresh_token]": "refresh", "auth[member_id]": "portal",
        "auth[application_token]": "secret"}
    assert client.post("/auth/install", data=payload).status_code == 200
    assert client.post("/auth/install", data={**payload, "auth[access_token]": "employee"}).status_code == 403
    assert client.post("/auth/install", data={**payload, "auth[member_id]": "other-portal"}).status_code == 403
    assert client.post("/auth/install", data={**payload, "auth[application_token]": "rotated"}).status_code == 200
    assert json.loads(auth.AUTH_FILE.read_text())["application_token"] == "rotated"


def test_cross_origin_mutation_is_rejected():
    client = TestClient(app)
    assert client.post("/my/assignments/fake/start", headers={"Origin": "https://evil.example"}).status_code == 403

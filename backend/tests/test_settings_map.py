from fastapi.testclient import TestClient

from app.auth import current_employee
from app.db import get_db
from app.main import app
from app.models import Employee


def test_project_map_requires_admin_role_and_serves_both_views():
    client = TestClient(app)
    app.dependency_overrides[get_db] = lambda: None
    try:
        assert client.get("/admin/settings/project-map/architecture").status_code == 401
        app.dependency_overrides[current_employee] = lambda: Employee(
            bitrix_id=501, first_name="Test", last_name="Employee", local_role="employee"
        )
        assert client.get("/admin/settings/project-map/architecture").status_code == 403
        app.dependency_overrides[current_employee] = lambda: Employee(
            bitrix_id=502, first_name="Test", last_name="Admin", local_role="admin"
        )
        for view in ("architecture", "code"):
            response = client.get(f"/admin/settings/project-map/{view}")
            assert response.status_code == 200
            assert "text/html" in response.headers["content-type"]
            assert response.headers["cache-control"] == "no-store"
            assert "<!DOCTYPE html>" in response.text[:100]
        assert client.get("/admin/settings/project-map/unknown").status_code == 404
    finally:
        app.dependency_overrides.clear()

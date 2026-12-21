import asyncio

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from urllib.parse import urlparse
from sqlalchemy import text
from app.db import SessionLocal
from app.auth import router as auth_router
from app.courses import router as courses_router
from app.employees import router as employees_router
from app.knowledge import router as knowledge_router
from app.course_program import router as course_program_router
from app.campaigns import router as campaigns_router
from app.learning import router as learning_router
from app.tests_authoring import router as tests_authoring_router
from app.tests_learning import router as tests_learning_router
from app.reviews import router as reviews_router
from app.media import router as media_router
from app.media_watch import router as media_watch_router
from app.settings import router as settings_router
from app.google_reader import router as google_reader_router
from app.profile import router as profile_router
from app.review_center import router as review_center_router
from app.review_statistics import router as review_statistics_router

app = FastAPI(title="RTM Education Next", docs_url=None, redoc_url=None, openapi_url=None)
request_slots = asyncio.Semaphore(8)


@app.middleware("http")
async def reject_cross_origin_mutations(request: Request, call_next):
    if request.method not in {"GET", "HEAD", "OPTIONS"} and request.url.path not in {
        "/auth/install", "/auth/app", "/auth/launch"
    }:
        if request.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse({"detail": "Cross-origin request rejected"}, status_code=403)
        origin = request.headers.get("origin")
        if origin:
            parsed = urlparse(origin)
            host = request.headers.get("host", "").lower()
            if parsed.scheme not in {"http", "https"} or parsed.netloc.lower() != host:
                return JSONResponse({"detail": "Cross-origin request rejected"}, status_code=403)
    try:
        await asyncio.wait_for(request_slots.acquire(), timeout=20)
    except TimeoutError:
        return JSONResponse({"detail": "Server is busy; please retry"}, status_code=503)
    try:
        return await call_next(request)
    finally:
        request_slots.release()
app.include_router(auth_router)
app.include_router(courses_router)
app.include_router(employees_router)
app.include_router(knowledge_router)
app.include_router(course_program_router)
app.include_router(campaigns_router)
app.include_router(learning_router)
app.include_router(tests_authoring_router)
app.include_router(tests_learning_router)
app.include_router(reviews_router)
app.include_router(media_router)
app.include_router(media_watch_router)
app.include_router(settings_router)
app.include_router(google_reader_router)
app.include_router(profile_router)
app.include_router(review_center_router)
app.include_router(review_statistics_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/ready")
def ready() -> dict[str, str]:
    if SessionLocal is None:
        raise HTTPException(503, "Database is unavailable")
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(503, "Database is unavailable") from exc
    return {"status": "ready"}

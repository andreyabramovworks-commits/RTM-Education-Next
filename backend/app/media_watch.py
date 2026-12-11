"""Server-checked watch intervals for assigned, uploaded videos."""

import math
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import current_employee
from app.db import get_db
from app.models import (Article, ArticleRevision, Assignment, AssignmentCampaign,
                        CourseItem, Employee, MediaAsset, MediaWatchProgress)

router = APIRouter(prefix="/my/assignments", tags=["media-watch"])


class WatchTick(BaseModel):
    position_seconds: float = Field(ge=0)
    playing: bool


def video_nodes(value: object) -> list[dict]:
    found = []
    if isinstance(value, dict):
        if value.get("type") == "mediaEmbed" and isinstance(value.get("attrs"), dict):
            found.append(value["attrs"])
        for nested in value.values():
            found.extend(video_nodes(nested))
    elif isinstance(value, list):
        for nested in value:
            found.extend(video_nodes(nested))
    return found


def assignment_bodies(db: Session, campaign: AssignmentCampaign) -> list[dict]:
    if campaign.target_type == "article_revision":
        revision = db.get(ArticleRevision, campaign.target_id)
        return [revision.body_snapshot] if revision else []
    if campaign.target_type == "course_article":
        article = db.get(Article, campaign.target_id)
        return [article.body] if article else []
    if campaign.target_type == "course":
        article_ids = db.scalars(select(CourseItem.article_id).where(
            CourseItem.course_id == campaign.target_id, CourseItem.kind == "article",
            CourseItem.article_id.is_not(None))).all()
        return [article.body for article in db.scalars(select(Article).where(Article.id.in_(article_ids))).all()]
    return []


def threshold_for_asset(bodies: list[dict], asset_id: uuid.UUID) -> int | None:
    thresholds = []
    for body in bodies:
        for attrs in video_nodes(body):
            if attrs.get("assetId") == str(asset_id) and attrs.get("completionMode") == "watch":
                threshold = attrs.get("watchThresholdPercent")
                if isinstance(threshold, int) and 50 <= threshold <= 100:
                    thresholds.append(threshold)
    return max(thresholds) if thresholds else None


def covered_percent(progress: MediaWatchProgress | None, duration: float) -> float:
    if progress is None or duration <= 0:
        return 0.0
    return round(min(100.0, 100.0 * covered_seconds(progress) / duration), 1)


def covered_seconds(progress: MediaWatchProgress | None) -> float:
    return sum(max(0.0, end - start) for start, end in progress.covered_ranges) if progress else 0.0


def merge_range(ranges: list, start: float, end: float) -> list[list[float]]:
    merged = []
    for left, right in sorted([*ranges, [start, end]]):
        if merged and left <= merged[-1][1] + 0.25:
            merged[-1][1] = max(merged[-1][1], right)
        else:
            merged.append([left, right])
    return merged


def require_watched_videos(db: Session, assignment: Assignment, body: dict) -> None:
    for attrs in video_nodes(body):
        if attrs.get("completionMode") != "watch":
            continue
        try:
            asset_id = uuid.UUID(str(attrs.get("assetId")))
        except ValueError as exc:
            raise HTTPException(409, "Video is missing") from exc
        asset = db.get(MediaAsset, asset_id)
        if asset is None or asset.source_type != "upload" or asset.kind != "video" or not asset.duration_seconds:
            raise HTTPException(409, "Automatic watch confirmation is available only for uploaded video")
        threshold = threshold_for_asset([body], asset_id)
        if threshold is None:
            raise HTTPException(409, "Video watch threshold is invalid")
        progress = db.scalar(select(MediaWatchProgress).where(
            MediaWatchProgress.assignment_id == assignment.id, MediaWatchProgress.asset_id == asset.id))
        if covered_seconds(progress) < asset.duration_seconds * threshold / 100:
            raise HTTPException(409, f"Watch at least {threshold}% of the required video")


def context(db: Session, assignment_id: uuid.UUID, asset_id: uuid.UUID, employee: Employee):
    assignment = db.scalar(select(Assignment).where(
        Assignment.id == assignment_id, Assignment.employee_id == employee.id))
    campaign = db.get(AssignmentCampaign, assignment.campaign_id) if assignment else None
    asset = db.get(MediaAsset, asset_id)
    if not assignment or not campaign or campaign.status != "active" or not asset:
        raise HTTPException(404)
    if asset.kind != "video" or asset.source_type != "upload" or not asset.duration_seconds:
        raise HTTPException(409, "Watch tracking is unavailable for this source")
    bodies = assignment_bodies(db, campaign)
    threshold = threshold_for_asset(bodies, asset_id)
    if threshold is None:
        raise HTTPException(404)
    return assignment, asset, threshold


@router.get("/{assignment_id}/media/{asset_id}/watch")
def watch_status(assignment_id: uuid.UUID, asset_id: uuid.UUID, db: Session = Depends(get_db),
                 employee: Employee = Depends(current_employee)):
    assignment, asset, threshold = context(db, assignment_id, asset_id, employee)
    progress = db.scalar(select(MediaWatchProgress).where(
        MediaWatchProgress.assignment_id == assignment.id, MediaWatchProgress.asset_id == asset.id))
    percent = covered_percent(progress, asset.duration_seconds)
    return {"percent": percent, "threshold": threshold,
            "complete": covered_seconds(progress) >= asset.duration_seconds * threshold / 100}


@router.post("/{assignment_id}/media/{asset_id}/watch")
def watch_tick(assignment_id: uuid.UUID, asset_id: uuid.UUID, payload: WatchTick,
               db: Session = Depends(get_db), employee: Employee = Depends(current_employee)):
    assignment, asset, threshold = context(db, assignment_id, asset_id, employee)
    # Serialize first ticks too: the progress row does not exist yet when two
    # player tabs send their first event concurrently.
    db.execute(select(Assignment.id).where(Assignment.id == assignment.id).with_for_update())
    if assignment.status not in ("in_progress", "completed"):
        raise HTTPException(409, "Start assignment first")
    position = payload.position_seconds
    if not math.isfinite(position) or position > asset.duration_seconds + 1:
        raise HTTPException(422, "Invalid playback position")
    progress = db.scalar(select(MediaWatchProgress).where(
        MediaWatchProgress.assignment_id == assignment.id,
        MediaWatchProgress.asset_id == asset.id).with_for_update())
    now = datetime.now(timezone.utc)
    if progress is None:
        progress = MediaWatchProgress(assignment_id=assignment.id, asset_id=asset.id,
            employee_id=employee.id, covered_ranges=[], last_position=position,
            last_seen_at=now, was_playing=payload.playing)
        db.add(progress)
    else:
        elapsed = (now - progress.last_seen_at).total_seconds() if progress.last_seen_at else 0
        delta = position - progress.last_position if progress.last_position is not None else -1
        if progress.was_playing and 0 < elapsed <= 15 and 0 < delta <= elapsed * 1.25 + 0.5:
            progress.covered_ranges = merge_range(progress.covered_ranges,
                round(progress.last_position, 2), round(min(position, asset.duration_seconds), 2))
        progress.last_position = position
        progress.last_seen_at = now
        progress.was_playing = payload.playing
    percent = covered_percent(progress, asset.duration_seconds)
    complete = covered_seconds(progress) >= asset.duration_seconds * threshold / 100
    if complete and progress.completed_at is None:
        progress.completed_at = now
    db.commit()
    return {"percent": percent, "threshold": threshold, "complete": complete}

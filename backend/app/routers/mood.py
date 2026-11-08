# Yuva Saarthi — Daily Mood Grading & Weekly Summary Router
# Reference: Psychiatrist-Driven Features §2

import logging
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, status, Query

from app.dependencies import get_current_user, AuthenticatedUser
from app.schemas import MoodCheckinRequest, MoodLogItem, WeeklyMoodSummary
from app.services.mood_service import (
    record_mood_entry,
    get_user_mood_history,
    compute_weekly_mood_summary,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/mood", tags=["mood"])


@router.post(
    "/checkin",
    response_model=MoodLogItem,
    status_code=status.HTTP_201_CREATED,
    summary="Log daily mood grade (1-10) via one-tap check-in",
)
def submit_mood_checkin(
    payload: MoodCheckinRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """
    Records a one-tap daily mood grade (1-10) from the user.
    """
    factors = []
    if payload.tags:
        factors = [{"factor": t, "confidence": 1.0, "is_hypothesis": False} for t in payload.tags]

    entry = record_mood_entry(
        user_id=current_user.user_id,
        score=payload.score,
        emotion=payload.emotion,
        source="one_tap",
        contributing_factors=factors,
        notes=payload.notes,
    )

    return MoodLogItem(
        id=str(entry["id"]),
        user_id=str(entry["user_id"]),
        score=entry["score"],
        emotion=entry["emotion"],
        contributing_factors=entry.get("contributing_factors"),
        source=entry.get("source", "one_tap"),
        notes=entry.get("notes"),
        created_at=entry["created_at"],
    )


@router.get(
    "/weekly-summary",
    response_model=WeeklyMoodSummary,
    status_code=status.HTTP_200_OK,
    summary="Get 7-day emotional trend, patterns, best/worst day, and streak",
)
def get_weekly_summary(
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """
    Computes psychiatric weekly trend aggregation:
    - Average score
    - Trend (improving, stable, declining)
    - Best and worst days
    - Recurring triggers & patterns
    - Streak count
    """
    summary = compute_weekly_mood_summary(user_id=current_user.user_id)
    return WeeklyMoodSummary(**summary)


@router.get(
    "/history",
    response_model=List[MoodLogItem],
    status_code=status.HTTP_200_OK,
    summary="Get historical mood check-in records for current user",
)
def get_mood_logs(
    days: int = Query(14, ge=1, le=90, description="Number of past days to query"),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """
    Returns list of mood entries ordered chronologically.
    """
    logs = get_user_mood_history(user_id=current_user.user_id, days=days)
    return [
        MoodLogItem(
            id=str(l["id"]),
            user_id=str(l["user_id"]),
            score=l["score"],
            emotion=l["emotion"],
            contributing_factors=l.get("contributing_factors"),
            source=l.get("source", "chat"),
            notes=l.get("notes"),
            created_at=l["created_at"],
        )
        for l in logs
    ]


# Yuva Saarthi — Share Summary Router
# Authenticated endpoints for generating, creating, listing, and revoking share links,
# plus a public unauthenticated endpoint for viewing a shared summary by token.

from typing import List
from fastapi import APIRouter, Depends, status

from app.dependencies import get_current_user, AuthenticatedUser
from app.schemas import (
    ShareSummaryGenerateRequest,
    ShareSummaryGenerateResponse,
    ShareSummaryCreateRequest,
    ShareSummaryCreateResponse,
    PublicSharedSummaryResponse,
    ShareSummaryListItem,
    ShareRevokeResponse,
)
from app.services.share_service import (
    generate_user_summary,
    create_share_link,
    validate_share_token,
    list_user_shares,
    revoke_share_link,
)

router = APIRouter(prefix="/share", tags=["share"])


@router.post(
    "/summary/generate",
    response_model=ShareSummaryGenerateResponse,
    status_code=status.HTTP_200_OK,
    summary="Generate a non-identifying well-being summary ready for sharing",
)
def generate_shareable_summary(
    payload: ShareSummaryGenerateRequest = ShareSummaryGenerateRequest(),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    result = generate_user_summary(
        user_id=current_user.user_id,
        session_id=payload.session_id,
    )
    return ShareSummaryGenerateResponse(**result)


@router.post(
    "/summary",
    response_model=ShareSummaryCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an expiring public share link for a summary",
)
def create_shared_summary(
    payload: ShareSummaryCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    created = create_share_link(
        user_id=current_user.user_id,
        summary_text=payload.summary_text,
        title=payload.title,
        session_id=payload.session_id,
        expires_in_hours=payload.expires_in_hours,
    )
    return ShareSummaryCreateResponse(
        id=str(created["id"]),
        token=created["token"],
        share_url=created["share_url"],
        title=created["title"],
        summary_text=created["summary_text"],
        expires_at=created.get("expires_at"),
        created_at=created["created_at"],
    )


@router.get(
    "",
    response_model=List[ShareSummaryListItem],
    status_code=status.HTTP_200_OK,
    summary="List share links created by the current user",
)
def get_my_share_links(
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    items = list_user_shares(user_id=current_user.user_id)
    return [
        ShareSummaryListItem(
            id=str(item["id"]),
            title=item.get("title") or "Well-Being Summary",
            summary_text=item["summary_text"],
            revoked=bool(item.get("revoked", False)),
            expires_at=item.get("expires_at"),
            created_at=item["created_at"],
        )
        for item in items
    ]


@router.delete(
    "/{share_id}",
    response_model=ShareRevokeResponse,
    status_code=status.HTTP_200_OK,
    summary="Revoke an existing share link by UUID",
)
def delete_or_revoke_share_link(
    share_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    record = revoke_share_link(share_id=share_id, user_id=current_user.user_id)
    return ShareRevokeResponse(
        success=True,
        id=str(record["id"]),
        revoked=bool(record.get("revoked", True)),
        message="Share link revoked successfully.",
    )


@router.get(
    "/{token:path}",
    response_model=PublicSharedSummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="Publicly retrieve a shared summary via its signed token",
)
def get_public_shared_summary(token: str):
    """
    Public read-only endpoint — does NOT require user authentication.
    Validates token signature, purpose, UUID format, revocation, and expiration.
    """
    record = validate_share_token(token)
    return PublicSharedSummaryResponse(
        id=str(record["id"]),
        title=record.get("title") or "Well-Being Summary",
        summary_text=record["summary_text"],
        created_at=record["created_at"],
        expires_at=record.get("expires_at"),
    )

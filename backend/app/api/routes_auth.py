"""Google Sign-In authentication and OAuth configuration endpoints."""

from typing import Optional
from fastapi import APIRouter, Header, HTTPException, status
from pydantic import BaseModel, Field

from app.config import settings
from app.services import auth_service
from app.services.auth_service import (
    _extract_bearer_token,
    create_user_session,
    get_effective_google_client_id,
    get_user_by_session_token,
    revoke_session_token,
    set_google_client_id,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class GoogleSignInRequest(BaseModel):
    credential: str = Field(..., min_length=10, description="Google Identity Services ID token")
    client_id: Optional[str] = Field(default=None, description="Optional Google OAuth Client ID")


class UpdateAuthConfigRequest(BaseModel):
    google_client_id: str = Field(default="", description="Google Cloud OAuth 2.0 Web Client ID")


@router.get("/config")
def get_auth_config():
    """Return Google OAuth Client ID and whether backend enforcement is active."""
    client_id = get_effective_google_client_id()
    return {
        "google_client_id": client_id,
        "google_auth_configured": bool(client_id),
        "require_google_auth": settings.require_google_auth,
    }


@router.put("/config")
def update_auth_config(payload: UpdateAuthConfigRequest):
    """Save Google OAuth Client ID in SQLite app_settings."""
    saved = set_google_client_id(payload.google_client_id)
    return {
        "google_client_id": saved,
        "google_auth_configured": bool(saved),
        "require_google_auth": settings.require_google_auth,
    }


@router.post("/google")
def sign_in_with_google(payload: GoogleSignInRequest):
    """Verify Google ID token and issue a TerraSense AI session."""
    try:
        profile = auth_service.verify_google_id_token(
            credential=payload.credential,
            expected_client_id=payload.client_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    session = create_user_session(profile)
    return session


@router.get("/me")
def get_current_user(authorization: Optional[str] = Header(default=None)):
    """Verify active session token and return signed-in Google user profile."""
    token = _extract_bearer_token(authorization)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing session token.")
    user = get_user_by_session_token(token)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session.")
    return {"user": user}


@router.post("/logout")
def logout(authorization: Optional[str] = Header(default=None)):
    """Revoke current session token."""
    token = _extract_bearer_token(authorization)
    if token:
        revoke_session_token(token)
    return {"message": "Signed out successfully."}

"""Google Identity Services token verification and local SQLite session management."""

import hashlib
import secrets
import time
from typing import Any, Dict, Optional

import httpx
from fastapi import Header, HTTPException, status

from app.config import settings
from app.database.connection import get_db

GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"


def get_effective_google_client_id() -> str:
    """Return Google OAuth Client ID from SQLite app_settings or .env."""
    try:
        with get_db() as conn:
            row = conn.execute(
                "SELECT value FROM app_settings WHERE key = 'google_client_id'"
            ).fetchone()
            if row and row["value"].strip():
                return row["value"].strip()
    except Exception:
        pass
    return (settings.google_client_id or "").strip()


def set_google_client_id(client_id: str) -> str:
    """Persist Google OAuth Client ID in SQLite app_settings."""
    cleaned = client_id.strip()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO app_settings (key, value, updated_at)
            VALUES ('google_client_id', ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
            """,
            (cleaned,),
        )
    return cleaned


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def verify_google_id_token(
    credential: str,
    expected_client_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Verify a Google ID token against Google's tokeninfo endpoint."""
    if not credential or not credential.strip():
        raise ValueError("Missing Google credential token.")

    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(GOOGLE_TOKENINFO_URL, params={"id_token": credential.strip()})
    except httpx.HTTPError as exc:
        raise RuntimeError(f"Unable to reach Google token verification service: {exc}") from exc

    if resp.status_code != 200:
        raise ValueError("Invalid or expired Google Sign-In token.")

    payload = resp.json()
    aud = str(payload.get("aud") or "").strip()
    configured_id = (expected_client_id or get_effective_google_client_id()).strip()
    if configured_id and aud != configured_id:
        raise ValueError("Google token audience does not match configured Google Client ID.")

    email_verified = str(payload.get("email_verified") or "").lower() == "true"
    if not email_verified:
        raise ValueError("Google account email is not verified.")

    exp = int(payload.get("exp") or 0)
    if exp <= int(time.time()):
        raise ValueError("Google Sign-In token has expired.")

    sub = str(payload.get("sub") or "").strip()
    email = str(payload.get("email") or "").strip()
    if not sub or not email:
        raise ValueError("Google token is missing required user identity fields.")

    name = str(payload.get("name") or email.split("@")[0]).strip()
    picture = str(payload.get("picture") or "").strip() or None
    return {
        "google_sub": sub,
        "email": email,
        "name": name,
        "picture": picture,
    }


def create_user_session(profile: Dict[str, Any]) -> Dict[str, Any]:
    """Upsert Google user into SQLite and create a session token."""
    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_token(raw_token)
    expires_at = int(time.time()) + settings.session_ttl_seconds

    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO users (google_sub, email, name, picture, last_login_at)
            VALUES (?, ?, ?, ?, datetime('now'))
            ON CONFLICT(google_sub) DO UPDATE SET
                email = excluded.email,
                name = excluded.name,
                picture = excluded.picture,
                last_login_at = datetime('now')
            """,
            (
                profile["google_sub"],
                profile["email"],
                profile["name"],
                profile.get("picture"),
            ),
        )
        user_row = conn.execute(
            "SELECT id, google_sub, email, name, picture, last_login_at FROM users WHERE google_sub = ?",
            (profile["google_sub"],),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO user_sessions (token_hash, user_id, expires_at)
            VALUES (?, ?, ?)
            """,
            (token_hash, user_row["id"], expires_at),
        )

    return {
        "token": raw_token,
        "expires_at": expires_at,
        "user": dict(user_row),
    }


def get_user_by_session_token(token: str) -> Optional[Dict[str, Any]]:
    """Look up an active, non-expired session by Bearer token."""
    if not token:
        return None
    token_hash = _hash_token(token.strip())
    now = int(time.time())

    with get_db() as conn:
        row = conn.execute(
            """
            SELECT u.id, u.google_sub, u.email, u.name, u.picture, u.last_login_at, s.expires_at
            FROM user_sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ?
            """,
            (token_hash,),
        ).fetchone()
        if not row:
            return None
        if row["expires_at"] <= now:
            conn.execute("DELETE FROM user_sessions WHERE token_hash = ?", (token_hash,))
            return None
        return dict(row)


def revoke_session_token(token: str) -> None:
    """Delete a session token from SQLite."""
    if not token:
        return
    with get_db() as conn:
        conn.execute("DELETE FROM user_sessions WHERE token_hash = ?", (_hash_token(token.strip()),))


def _extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def require_authenticated_user(
    authorization: Optional[str] = Header(default=None),
) -> Optional[Dict[str, Any]]:
    """Enforce Google-authenticated session on protected routes when REQUIRE_GOOGLE_AUTH=true."""
    if not settings.require_google_auth:
        return None

    token = _extract_bearer_token(authorization)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google Sign-In required to access TerraSense AI.",
        )

    user = get_user_by_session_token(token)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or invalid. Please sign in with Google again.",
        )
    return user

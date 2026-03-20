"""FastAPI dependencies — JWT auth, RBAC, DB session."""
from __future__ import annotations
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt
from sqlalchemy import text
from backend.db.session import get_session
from backend.config import settings

bearer_scheme = HTTPBearer(auto_error=False)


def _decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
):
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = _decode_token(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Bad token payload")

    with get_session() as session:
        row = session.execute(
            text("SELECT id, email, name, role, is_active FROM users WHERE id = :uid"),
            {"uid": user_id},
        ).fetchone()

    if not row or not row.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive")

    return {"id": row.id, "email": row.email, "name": row.name, "role": row.role}


def require_role(*roles: str):
    """Dependency factory that enforces one of the given roles."""
    def _check(current_user: dict = Depends(get_current_user)):
        if current_user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user
    return _check


require_admin = require_role("admin")
require_reviewer_or_admin = require_role("admin", "reviewer")

"""Auth routes — login and register."""
from __future__ import annotations
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from jose import jwt
from passlib.context import CryptContext
from sqlalchemy import text

from backend.db.session import get_session
from backend.config import settings

router = APIRouter(prefix="/api/auth", tags=["auth"])
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    name: str
    password: str
    role: str = "reviewer"


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


def _make_token(user_id: str, role: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expire_minutes)
    return jwt.encode(
        {"sub": user_id, "role": role, "exp": expire},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest):
    with get_session() as session:
        row = session.execute(
            text("SELECT id, email, name, role, password_hash, is_active FROM users WHERE email = :email"),
            {"email": body.email.lower().strip()},
        ).fetchone()

    if not row or not row.is_active:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    if not pwd_ctx.verify(body.password, row.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = _make_token(row.id, row.role)
    return TokenResponse(
        access_token=token,
        user={"id": row.id, "email": row.email, "name": row.name, "role": row.role},
    )


@router.post("/register", response_model=TokenResponse, status_code=201)
def register(body: RegisterRequest):
    if body.role not in ("admin", "reviewer"):
        raise HTTPException(status_code=400, detail="Invalid role. Must be 'admin' or 'reviewer'")

    with get_session() as session:
        existing = session.execute(
            text("SELECT id FROM users WHERE email = :email"),
            {"email": body.email.lower().strip()},
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Email already registered")

        user_id = str(uuid.uuid4())
        session.execute(text("""
            INSERT INTO users (id, email, name, password_hash, role, is_active)
            VALUES (:id, :email, :name, :ph, :role, true)
        """), {
            "id": user_id,
            "email": body.email.lower().strip(),
            "name": body.name,
            "ph": pwd_ctx.hash(body.password),
            "role": body.role,
        })

    token = _make_token(user_id, body.role)
    return TokenResponse(
        access_token=token,
        user={"id": user_id, "email": body.email.lower(), "name": body.name, "role": body.role},
    )

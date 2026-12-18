import logging
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from pwdlib import PasswordHash
from sqlmodel import Session

from database import get_session
from models.user import User

log = logging.getLogger(__name__)

# Signs every token. Anyone who knows it can forge a login, so it comes from a Secret.
# Without one (local dev), a random key is used - tokens then stop working on restart.
JWT_SECRET = os.getenv("JWT_SECRET") or secrets.token_hex(32)
if not os.getenv("JWT_SECRET"):
    log.warning("JWT_SECRET not set - using a random key; logins won't survive a restart")

JWT_ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = int(os.getenv("TOKEN_EXPIRE_MINUTES", "60"))

password_hash = PasswordHash.recommended()  # Argon2

# Checked against when the email doesn't exist, so a wrong email takes as long as a
# wrong password - otherwise response timing would reveal which emails have accounts
_DUMMY_HASH = password_hash.hash("not-a-real-password")

# Tells FastAPI (and the /docs "Authorize" button) where to get a token
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str | None) -> bool:
    if hashed is None:
        password_hash.verify(password, _DUMMY_HASH)
        return False
    return password_hash.verify(password, hashed)


def create_access_token(user_id: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(minutes=TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    session: Annotated[Session, Depends(get_session)],
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        # Checks the signature and the expiry; algorithms is pinned so a token
        # can't choose a weaker one (or "none")
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = int(payload["sub"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise unauthorized

    user = session.get(User, user_id)
    if user is None:  # account deleted after the token was issued
        raise unauthorized
    return user


# Any route that declares a CurrentUser parameter requires a valid login
CurrentUser = Annotated[User, Depends(get_current_user)]

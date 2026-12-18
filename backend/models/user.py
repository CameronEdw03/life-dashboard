from datetime import datetime, timezone
from typing import TYPE_CHECKING

from pydantic import field_validator
from sqlmodel import SQLModel, Field, Relationship

if TYPE_CHECKING:
    from models.classes import Classes


class User(SQLModel, table=True):
    # "user" is a reserved word in Postgres, so the table is "users"
    __tablename__ = "users"

    id: int | None = Field(default=None, primary_key=True)
    email: str = Field(unique=True, index=True)
    hashed_password: str
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )

    classes: list["Classes"] = Relationship(back_populates="owner", cascade_delete=True)


# What a client sends to sign up
class UserCreate(SQLModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=8, max_length=128)

    # Store emails one way, so "Cam@X.com" and "cam@x.com" are the same account
    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().lower()
        local, _, domain = value.partition("@")
        if not local or "." not in domain:
            raise ValueError("must be a valid email address")
        return value


# What the API sends back - never includes the password hash
class UserPublic(SQLModel):
    id: int
    email: str
    created_at: datetime


# What a successful login returns
class Token(SQLModel):
    access_token: str
    token_type: str = "bearer"

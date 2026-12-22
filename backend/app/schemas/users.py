"""Схемы пользователя и входа — исполняемая версия docs/contract.md, «Пользователи»."""

from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    EmailStr,
    StringConstraints,
)

from app.schemas.base import CamelModel

# Длина адреса по RFC 5321; та же длина у столбца users.email.
EMAIL_MAX_LENGTH = 254
PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128


def normalize_email(value: str) -> str:
    """Email хранится и ищется без пробелов по краям и в нижнем регистре."""
    return value.strip().lower()


def _strip(value: Any) -> Any:
    return value.strip() if isinstance(value, str) else value


Email = Annotated[EmailStr, BeforeValidator(_strip), AfterValidator(normalize_email)]
# Пробелы в пароле значимы и не обрезаются; длина — в символах Unicode.
Password = Annotated[
    str,
    StringConstraints(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH),
]


class UserCreate(CamelModel):
    """Тело регистрации."""

    email: Email
    password: Password


class User(CamelModel):
    """Пользователь в ответах API: без пароля и хэша."""

    id: UUID
    email: str


class Token(BaseModel):
    """Ответ входа по стандарту OAuth2. Имена полей задаёт стандарт (RFC 6749),
    поэтому здесь snake_case — осознанное исключение из docs/adr/0001."""

    access_token: str
    token_type: Literal["bearer"]

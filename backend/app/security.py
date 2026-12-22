"""Пароли и токены: хэши Argon2 через pwdlib, JWT HS256 через PyJWT.

Решение о токене — docs/adr/0004. Секрет — только из переменной окружения
JWT_SECRET, значения по умолчанию нет.
"""

import os
from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from pwdlib import PasswordHash

ACCESS_TOKEN_LIFETIME = timedelta(minutes=60)
JWT_ALGORITHM = "HS256"
# RFC 7518, раздел 3.2: ключ HS256 не короче выхода SHA-256. PyJWT 2.15
# предупреждает о более коротком ключе, мы не запускаемся вовсе.
JWT_SECRET_MIN_BYTES = 32

# Рекомендованные настройки pwdlib — Argon2id.
_hasher = PasswordHash.recommended()
# Хэш для сравнения, когда пользователя нет или войти ему нельзя: ответ идёт
# столько же, сколько при неверном пароле, и по времени не узнать,
# зарегистрирован ли email.
_DUMMY_HASH = _hasher.hash("dummy password for equal timing")


class InvalidTokenError(Exception):
    """Токен не подходит: подпись, алгоритм, срок или поля. Причина не раскрывается."""


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    """Подходит ли пароль; без хэша (вход запрещён) — нет, за то же время."""
    if password_hash is None:
        _hasher.verify(password, _DUMMY_HASH)
        return False
    return _hasher.verify(password, password_hash)


def jwt_secret() -> str:
    secret = os.environ.get("JWT_SECRET")
    if not secret:
        raise RuntimeError("JWT_SECRET is not set")
    if len(secret.encode()) < JWT_SECRET_MIN_BYTES:
        raise RuntimeError(f"JWT_SECRET must be at least {JWT_SECRET_MIN_BYTES} bytes")
    return secret


def create_access_token(user_id: UUID, *, now: datetime | None = None) -> str:
    """Токен на ACCESS_TOKEN_LIFETIME. В нагрузке только sub и служебные iat, exp:
    она не шифруется, и личных данных в ней быть не должно."""
    issued_at = now or datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "iat": issued_at,
        "exp": issued_at + ACCESS_TOKEN_LIFETIME,
    }
    return jwt.encode(payload, jwt_secret(), algorithm=JWT_ALGORITHM)


def read_access_token(token: str) -> UUID:
    """id пользователя из токена. Алгоритм задан явно: токен с alg=none
    или с другим алгоритмом не пройдёт."""
    try:
        payload = jwt.decode(
            token,
            jwt_secret(),
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
        return UUID(payload["sub"])
    except (jwt.InvalidTokenError, ValueError):
        raise InvalidTokenError from None

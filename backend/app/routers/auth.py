"""Регистрация, вход и текущий пользователь — docs/contract.md, «Пользователи».

Вход — как в туториале FastAPI: форма OAuth2 (username = email, password),
ответ {"access_token", "token_type"}. Тогда кнопка Authorize в Swagger UI
работает без доработок.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from fastapi.security import OAuth2PasswordRequestForm

from app.auth import CurrentUserDep, authenticate
from app.schemas.errors import (
    EMAIL_TAKEN_RESPONSE,
    LOGIN_FAILED_RESPONSE,
    UNAUTHORIZED_RESPONSE,
)
from app.schemas.users import Token, User, UserCreate
from app.security import create_access_token, hash_password
from app.store import UsersDep

router = APIRouter(prefix="/api", tags=["auth"])


@router.post(
    "/auth/register",
    response_model=User,
    status_code=status.HTTP_201_CREATED,
    responses=EMAIL_TAKEN_RESPONSE,
)
def register(data: UserCreate, users: UsersDep) -> User:
    """Новый пользователь. Токен не выдаётся: фронт сразу входит сам."""
    user = users.create(data.email, hash_password(data.password))
    return User(id=user.id, email=user.email)


@router.post("/auth/login", response_model=Token, responses=LOGIN_FAILED_RESPONSE)
def login(
    form: Annotated[OAuth2PasswordRequestForm, Depends()], users: UsersDep
) -> Token:
    user = authenticate(users, form.username, form.password)
    return Token(access_token=create_access_token(user.id), token_type="bearer")


@router.get("/me", response_model=User, responses=UNAUTHORIZED_RESPONSE)
def me(user: CurrentUserDep) -> User:
    return user

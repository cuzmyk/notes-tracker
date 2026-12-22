"""Кто делает запрос: вход по email и паролю, текущий пользователь по токену.

get_current_user — единственная точка проверки токена. Роутеры записок и тегов
подключают её на уровне роутера, а пользователя передают в каждый метод
NotesRepository.
"""

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

from app.models import UserRow
from app.schemas.users import PASSWORD_MAX_LENGTH, User, normalize_email
from app.security import InvalidTokenError, read_access_token, verify_password
from app.store import UsersDep

# tokenUrl — эндпоинт входа: по нему работает кнопка Authorize в Swagger UI.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

# Одно сообщение на неверный email и неверный пароль: ответ не подсказывает,
# зарегистрирован ли адрес. Фронт показывает «Неверный email или пароль».
INVALID_CREDENTIALS = "Incorrect email or password"
# Одно сообщение на любой негодный токен, без причины.
INVALID_TOKEN = "Could not validate credentials"


def unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def authenticate(users: UsersDep, email: str, password: str) -> UserRow:
    """Пользователь по email и паролю или 401."""
    if len(password) > PASSWORD_MAX_LENGTH:
        # Такого пароля нет ни у кого; Argon2 на мегабайтах не запускаем.
        raise unauthorized(INVALID_CREDENTIALS)
    user = users.get_by_email(normalize_email(email))
    if not verify_password(password, user.password_hash if user else None):
        raise unauthorized(INVALID_CREDENTIALS)
    assert user is not None
    return user


def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)], users: UsersDep
) -> User:
    """Пользователь по токену из заголовка Authorization или 401.

    Без заголовка 401 отвечает сам OAuth2PasswordBearer. Удалённый пользователь
    с ещё живым токеном — тоже 401.
    """
    try:
        user_id = read_access_token(token)
    except InvalidTokenError:
        raise unauthorized(INVALID_TOKEN) from None
    user = users.get(user_id)
    if user is None:
        raise unauthorized(INVALID_TOKEN)
    return User(id=user.id, email=user.email)


CurrentUserDep = Annotated[User, Depends(get_current_user)]

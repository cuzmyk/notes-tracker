"""Пользователи в PostgreSQL. Как и NotesRepository, сам commit не делает."""

from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models import UserRow
from app.repository import Clock, utc_now


class EmailTakenError(Exception):
    """Email уже зарегистрирован (409)."""


class UsersRepository:
    def __init__(self, session: Session, clock: Clock = utc_now) -> None:
        self._session = session
        self._clock = clock

    def get(self, user_id: UUID) -> UserRow | None:
        return self._session.get(UserRow, user_id)

    def get_by_email(self, email: str) -> UserRow | None:
        """email — уже нормализованный (app.schemas.users.normalize_email)."""
        return self._session.scalar(select(UserRow).where(UserRow.email == email))

    def create(self, email: str, password_hash: str) -> UserRow:
        """ON CONFLICT DO NOTHING: две одновременные регистрации одного email
        дают одну строку и один ответ 409, а не ошибку базы."""
        user_id = self._session.scalar(
            pg_insert(UserRow)
            .values(
                id=uuid4(),
                email=email,
                password_hash=password_hash,
                created_at=self._clock(),
            )
            .on_conflict_do_nothing(index_elements=[UserRow.email])
            .returning(UserRow.id)
        )
        if user_id is None:
            raise EmailTakenError
        user = self.get(user_id)
        assert user is not None
        return user

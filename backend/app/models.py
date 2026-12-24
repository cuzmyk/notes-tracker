"""Таблицы базы — docs/adr/0003 (теги), урок 14 (пользователи и владелец записки)
и docs/adr/0005 (статус записки).

Меняются только вместе с миграцией.
"""

from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Double,
    ForeignKey,
    SmallInteger,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.schemas.notes import (
    NOTE_STATUSES,
    STATUS_MAX_LENGTH,
    TAG_MAX_LENGTH,
    TITLE_MAX_LENGTH,
)
from app.schemas.users import EMAIL_MAX_LENGTH

# Значения — константы кода, не ввод пользователя: строка собирается один раз.
_KNOWN_STATUSES = ", ".join(f"'{status}'" for status in NOTE_STATUSES)


class UserRow(Base):
    __tablename__ = "users"
    # Регистр приводит приложение, а ограничение страхует уникальность:
    # «Alice@…» рядом с «alice@…» не появится, даже если запись пойдёт мимо него.
    __table_args__ = (CheckConstraint("email = lower(email)", name="email_lowercase"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    email: Mapped[str] = mapped_column(String(EMAIL_MAX_LENGTH), unique=True)
    # Только хэш Argon2 (app/security.py). NULL — войти нельзя: так миграция
    # заводит служебного demo, пароль ему задаёт app/seed.py.
    password_hash: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class NoteRow(Base):
    __tablename__ = "notes"
    # Список статусов — NoteStatus (docs/adr/0005); миграция повторяет его вручную.
    __table_args__ = (
        CheckConstraint(f"status IN ({_KNOWN_STATUSES})", name="status_known"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True)
    # Владелец. Каждый запрос к запискам фильтруется по нему (app/repository.py).
    owner_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    # varchar(n) в PostgreSQL считает символы, а не байты — как контракт.
    title: Mapped[str] = mapped_column(String(TITLE_MAX_LENGTH))
    body: Mapped[str] = mapped_column(Text)
    # Колонка доски. Позиции сравниваются только среди записок одного статуса.
    status: Mapped[str] = mapped_column(
        String(STATUS_MAX_LENGTH), server_default="todo"
    )
    position: Mapped[float] = mapped_column(Double, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    # Теги записки в порядке первых вхождений (контракт). Связи удаляет база
    # каскадом (passive_deletes) — ORM не загружает их перед удалением записки.
    # lazy="raise": теги загружаются только явно (selectinload), без N+1.
    tag_links: Mapped[list["NoteTagRow"]] = relationship(
        back_populates="note",
        order_by="NoteTagRow.position",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="raise",
    )


class TagRow(Base):
    __tablename__ = "tags"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    name: Mapped[str] = mapped_column(String(TAG_MAX_LENGTH), unique=True)


class NoteTagRow(Base):
    """Связь записки с тегом; составной ключ исключает дубли связей."""

    __tablename__ = "note_tags"

    note_id: Mapped[UUID] = mapped_column(
        ForeignKey("notes.id", ondelete="CASCADE"), primary_key=True
    )
    tag_id: Mapped[UUID] = mapped_column(
        ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    # Номер тега в записке (0, 1, …): строки таблицы сами порядка не хранят.
    position: Mapped[int] = mapped_column(SmallInteger)

    note: Mapped[NoteRow] = relationship(back_populates="tag_links")
    tag: Mapped[TagRow] = relationship(lazy="raise")

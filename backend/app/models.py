"""Таблицы базы — схема из docs/adr/0003. Меняются только вместе с миграцией."""

from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import DateTime, Double, ForeignKey, SmallInteger, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.schemas.notes import TAG_MAX_LENGTH, TITLE_MAX_LENGTH


class NoteRow(Base):
    __tablename__ = "notes"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    # varchar(n) в PostgreSQL считает символы, а не байты — как контракт.
    title: Mapped[str] = mapped_column(String(TITLE_MAX_LENGTH))
    body: Mapped[str] = mapped_column(Text)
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

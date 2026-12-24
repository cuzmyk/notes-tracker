"""Миграции: схема после них совпадает с моделями, downgrade откатывает всё,
миграции владельца и статуса проходят на базе с записками."""

from uuid import UUID, uuid4

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import Connection, inspect, text
from sqlalchemy.exc import IntegrityError

import app.models  # noqa: F401 — регистрирует таблицы в Base.metadata
from app.db import Base
from app.schemas.notes import NOTE_STATUSES
from app.seed import DEMO_EMAIL
from tests.conftest import alembic_config

TABLES = {"notes", "tags", "note_tags", "users"}
# Ревизия урока 13: записки без владельца.
BEFORE_OWNERS = "4d4185bf6dda"
# Ревизия урока 14: записки без статуса.
BEFORE_STATUSES = "d07aaeeb50d3"


def tables(connection: Connection) -> set[str]:
    return set(inspect(connection).get_table_names()) - {"alembic_version"}


def note_columns(connection: Connection) -> set[str]:
    return {column["name"] for column in inspect(connection).get_columns("notes")}


def test_schema_after_migrations_matches_models(connection: Connection) -> None:
    # Пустой список — autogenerate не нашёл бы, что добавить в новую миграцию.
    assert compare_metadata(MigrationContext.configure(connection), Base.metadata) == []


def test_downgrade_removes_everything_and_upgrade_restores(
    connection: Connection,
) -> None:
    # DDL в PostgreSQL транзакционный: фикстура откатит и этот цикл.
    config = alembic_config(connection)

    command.downgrade(config, "base")
    assert tables(connection) == set()

    command.upgrade(config, "head")
    assert tables(connection) == TABLES


def test_owner_migration_gives_existing_notes_to_demo(connection: Connection) -> None:
    """База с записками из урока 13: миграция не падает и отдаёт их demo."""
    config = alembic_config(connection)
    command.downgrade(config, BEFORE_OWNERS)
    ids = [uuid4(), uuid4()]
    for position, note_id in enumerate(ids, start=1):
        connection.execute(
            text(
                "INSERT INTO notes (id, title, body, position, created_at, updated_at)"
                " VALUES (:id, 'Старая', '', :position, now(), now())"
            ),
            {"id": note_id, "position": position * 1024},
        )

    command.upgrade(config, "head")

    demo = connection.execute(
        text("SELECT id, password_hash FROM users WHERE email = :email"),
        {"email": DEMO_EMAIL},
    ).one()
    assert demo.password_hash is None
    owners = connection.execute(text("SELECT id, owner_id FROM notes")).all()
    assert {(row.id, row.owner_id) for row in owners} == {
        (note_id, demo.id) for note_id in ids
    }
    owner_column = next(
        column
        for column in inspect(connection).get_columns("notes")
        if column["name"] == "owner_id"
    )
    assert owner_column["nullable"] is False

    # Откат: записки остаются, владелец и пользователи — нет.
    command.downgrade(config, BEFORE_OWNERS)
    assert "owner_id" not in note_columns(connection)
    assert "users" not in tables(connection)
    assert connection.execute(text("SELECT count(*) FROM notes")).scalar() == 2


def demo_id(connection: Connection) -> UUID:
    return connection.execute(
        text("SELECT id FROM users WHERE email = :email"), {"email": DEMO_EMAIL}
    ).scalar_one()


INSERT_NOTE = text(
    "INSERT INTO notes (id, owner_id, title, body, position, created_at, updated_at)"
    " VALUES (:id, :owner, 'Записка', '', 1024, now(), now())"
)
INSERT_NOTE_WITH_STATUS = text(
    "INSERT INTO notes"
    " (id, owner_id, title, body, position, created_at, updated_at, status)"
    " VALUES (:id, :owner, 'Записка', '', 1024, now(), now(), :status)"
)


def insert_note(connection: Connection, status: str | None = None) -> UUID:
    """Записка demo; без status — значение по умолчанию из схемы базы."""
    note_id = uuid4()
    params = {"id": note_id, "owner": demo_id(connection)}
    if status is None:
        connection.execute(INSERT_NOTE, params)
    else:
        connection.execute(INSERT_NOTE_WITH_STATUS, {**params, "status": status})
    return note_id


def test_status_migration_puts_existing_notes_to_todo(connection: Connection) -> None:
    """База с записками урока 14: столбец статуса добавляется без падения."""
    config = alembic_config(connection)
    command.downgrade(config, BEFORE_STATUSES)
    note_id = insert_note(connection)

    command.upgrade(config, "head")

    status = connection.execute(
        text("SELECT status FROM notes WHERE id = :id"), {"id": note_id}
    ).scalar_one()
    assert status == "todo"

    # Откат: записка остаётся, статус — нет.
    command.downgrade(config, BEFORE_STATUSES)
    assert "status" not in note_columns(connection)
    assert connection.execute(text("SELECT count(*) FROM notes")).scalar() == 1


@pytest.mark.parametrize("status", NOTE_STATUSES)
def test_database_accepts_every_status_of_the_schema(
    connection: Connection, status: str
) -> None:
    # Ограничение в миграции повторяет NoteStatus; автогенерация его не сверяет.
    note_id = insert_note(connection, status)

    saved = connection.execute(
        text("SELECT status FROM notes WHERE id = :id"), {"id": note_id}
    ).scalar_one()
    assert saved == status


def test_database_rejects_unknown_status(connection: Connection) -> None:
    with (
        pytest.raises(IntegrityError, match="ck_notes_status_known"),
        connection.begin_nested(),
    ):
        insert_note(connection, "later")

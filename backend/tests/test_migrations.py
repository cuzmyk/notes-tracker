"""Миграции: схема после них совпадает с моделями, downgrade откатывает всё,
миграция владельца проходит на базе с записками."""

from uuid import uuid4

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import Connection, inspect, text

import app.models  # noqa: F401 — регистрирует таблицы в Base.metadata
from app.db import Base
from app.seed import DEMO_EMAIL
from tests.conftest import alembic_config

TABLES = {"notes", "tags", "note_tags", "users"}
# Ревизия урока 13: записки без владельца.
BEFORE_OWNERS = "4d4185bf6dda"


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

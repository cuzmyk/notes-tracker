"""Миграции: схема после них совпадает с моделями, downgrade откатывает всё."""

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import Connection, inspect

import app.models  # noqa: F401 — регистрирует таблицы в Base.metadata
from app.db import Base
from tests.conftest import alembic_config

TABLES = {"notes", "tags", "note_tags"}


def tables(connection: Connection) -> set[str]:
    return set(inspect(connection).get_table_names()) - {"alembic_version"}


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

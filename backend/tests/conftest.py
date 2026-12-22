"""Тесты на отдельной базе из TEST_DATABASE_URL (по умолчанию notes_test).

- База пересоздаётся один раз на сессию тестов, схема — миграциями Alembic.
- Каждый тест идёт в транзакции, которую фикстура откатывает в конце.
- Запросы приложения работают в точках сохранения внутри этой транзакции:
  их commit и rollback настоящие (app/db.py), но после теста не остаётся ничего.
- База без суффикса _test не используется никогда: рабочие данные не пострадают.

Запуск из backend/: uv run --env-file ../.env pytest
"""

import os
import re
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Connection, Engine, create_engine, make_url, pool, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import Session, sessionmaker

from app.db import get_session_factory, make_engine
from app.main import app
from app.repository import NotesRepository
from app.schemas.notes import Note
from app.store import get_clock
from tests.factories import FakeClock

BACKEND_DIR = Path(__file__).resolve().parent.parent
TEST_DATABASE_NAME = re.compile(r"[a-z0-9_]+_test")


def get_test_database_url() -> URL:
    raw = os.environ.get("TEST_DATABASE_URL")
    if not raw:
        pytest.exit(
            "TEST_DATABASE_URL не задан: запускайте из backend/ "
            "командой uv run --env-file ../.env pytest (образец — .env.example)",
            returncode=2,
        )
    url = make_url(raw)
    if not TEST_DATABASE_NAME.fullmatch(url.database or ""):
        pytest.exit(
            f"Тесты работают только с базой *_test, а не {url.database!r}",
            returncode=2,
        )
    return url


def recreate_database(url: URL) -> None:
    """Пустая база с нуля: остатки прошлых запусков не влияют на тесты."""
    admin = create_engine(
        url.set(database="postgres"),
        isolation_level="AUTOCOMMIT",
        poolclass=pool.NullPool,
    )
    with admin.connect() as connection:
        # Имя базы не передаётся параметром — это идентификатор. Оно проверено
        # регулярным выражением выше и экранируется как идентификатор.
        name = connection.dialect.identifier_preparer.quote(url.database)
        connection.execute(text(f"DROP DATABASE IF EXISTS {name} WITH (FORCE)"))
        connection.execute(text(f"CREATE DATABASE {name}"))
    admin.dispose()


def alembic_config(connection: Connection) -> Config:
    config = Config(BACKEND_DIR / "alembic.ini")
    config.attributes["connection"] = connection
    config.attributes["configure_logger"] = False
    return config


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    url = get_test_database_url()
    recreate_database(url)
    engine = make_engine(url.render_as_string(hide_password=False))
    with engine.begin() as connection:
        command.upgrade(alembic_config(connection), "head")
    yield engine
    engine.dispose()


@pytest.fixture
def connection(engine: Engine) -> Iterator[Connection]:
    """Соединение теста; всё, что тест записал, откатывается в конце."""
    with engine.connect() as connection:
        transaction = connection.begin()
        try:
            yield connection
        finally:
            transaction.rollback()


@pytest.fixture
def session_factory(connection: Connection) -> sessionmaker[Session]:
    # Каждый commit сессии фиксирует точку сохранения, а не внешнюю транзакцию.
    return sessionmaker(
        bind=connection,
        join_transaction_mode="create_savepoint",
        expire_on_commit=False,
    )


@pytest.fixture
def db(session_factory: sessionmaker[Session]) -> Iterator[Session]:
    """Сессия для проверок в тесте — видит то же, что приложение."""
    with session_factory() as session:
        yield session


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def notes() -> list[Note]:
    """Начальные записки в базе; тест может переопределить фикстуру."""
    return []


@pytest.fixture
def client(
    session_factory: sessionmaker[Session], notes: list[Note], clock: FakeClock
) -> Iterator[TestClient]:
    with session_factory() as session:
        NotesRepository(session).import_notes(notes)
        session.commit()
    app.dependency_overrides[get_session_factory] = lambda: session_factory
    app.dependency_overrides[get_clock] = lambda: clock
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()

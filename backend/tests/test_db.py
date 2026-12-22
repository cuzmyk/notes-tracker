"""Слой базы вне контракта: транзакции, число запросов, ответ 503."""

from collections.abc import Iterator
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, Engine, event, func, select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session, sessionmaker

from app.db import get_session_factory, make_engine
from app.main import app
from app.models import NoteRow, NoteTagRow, TagRow
from app.schemas.notes import Note
from tests.factories import auth_headers, make_note


def count_rows(db: Session) -> dict[str, int]:
    return {
        model.__tablename__: db.scalar(select(func.count()).select_from(model)) or 0
        for model in (NoteRow, TagRow, NoteTagRow)
    }


class TestAtomicity:
    """Запрос сохраняется целиком или никак (сессия на запрос, app/db.py)."""

    @pytest.fixture
    def notes(self) -> list[Note]:
        return [make_note(title="Старая", tags=["работа"])]

    @pytest.fixture
    def failing_client(self, client: TestClient) -> TestClient:
        # 500 приходит ответом, а не исключением в тесте.
        return TestClient(app, raise_server_exceptions=False, headers=client.headers)

    def test_failure_in_the_middle_of_create_leaves_nothing(
        self,
        failing_client: TestClient,
        session_factory: sessionmaker[Session],
        db: Session,
    ) -> None:
        before = count_rows(db)

        def fail_after_links_are_written(session: Session, _context: Any) -> None:
            # Строки notes, tags и note_tags уже отправлены в базу — и тут сбой.
            if any(isinstance(obj, NoteTagRow) for obj in session.new):
                raise RuntimeError("сбой посреди создания записки")

        event.listen(session_factory, "after_flush", fail_after_links_are_written)
        try:
            response = failing_client.post(
                "/api/notes", json={"title": "Новая", "tags": ["новый-тег", "работа"]}
            )
        finally:
            event.remove(session_factory, "after_flush", fail_after_links_are_written)

        assert response.status_code == 500
        assert count_rows(db) == before
        assert failing_client.get("/api/tags").json() == ["работа"]

    def test_failed_commit_is_not_reported_as_success(
        self,
        failing_client: TestClient,
        session_factory: sessionmaker[Session],
        db: Session,
    ) -> None:
        before = count_rows(db)

        def fail_commit(_session: Session) -> None:
            raise RuntimeError("commit не прошёл")

        event.listen(session_factory, "before_commit", fail_commit)
        try:
            response = failing_client.post("/api/notes", json={"title": "Новая"})
        finally:
            event.remove(session_factory, "before_commit", fail_commit)

        # commit идёт до ответа (scope="function"), поэтому клиент не видит 201.
        assert response.status_code == 500
        assert count_rows(db) == before

    def test_update_of_tags_is_atomic(
        self,
        failing_client: TestClient,
        session_factory: sessionmaker[Session],
        notes: list[Note],
    ) -> None:
        note_id = str(notes[0].id)

        def fail_on_new_links(session: Session, _context: Any) -> None:
            if any(isinstance(obj, NoteTagRow) for obj in session.new):
                raise RuntimeError("сбой после удаления старых связей")

        event.listen(session_factory, "after_flush", fail_on_new_links)
        try:
            response = failing_client.patch(
                f"/api/notes/{note_id}", json={"title": "Другая", "tags": ["дом"]}
            )
        finally:
            event.remove(session_factory, "after_flush", fail_on_new_links)

        assert response.status_code == 500
        [note] = failing_client.get("/api/notes").json()
        assert (note["title"], note["tags"]) == ("Старая", ["работа"])


class TestQueryCount:
    @pytest.fixture
    def statements(self, connection: Connection) -> Iterator[list[str]]:
        captured: list[str] = []

        def capture(*args: Any) -> None:
            captured.append(args[2])  # (conn, cursor, statement, …)

        event.listen(connection, "before_cursor_execute", capture)
        yield captured
        event.remove(connection, "before_cursor_execute", capture)

    @pytest.mark.parametrize(
        "notes",
        [
            [make_note(tags=["a", "b"]) for _ in range(2)],
            [make_note(tags=["a", "b", "c"]) for _ in range(20)],
        ],
        ids=["2 notes", "20 notes"],
    )
    def test_list_takes_two_selects_for_any_number_of_notes(
        self, client: TestClient, statements: list[str], notes: list[Note]
    ) -> None:
        response = client.get("/api/notes")

        assert len(response.json()) == len(notes)
        selects = [sql for sql in statements if sql.lstrip().startswith("SELECT")]
        # Пользователь по токену, записки и теги всех записок — три запроса,
        # а не 2 + N.
        assert len(selects) == 3


class TestDatabaseUnavailable:
    @pytest.fixture
    def offline_client(self) -> Iterator[TestClient]:
        # Имя .invalid не резолвится (RFC 6761) — как имя db, когда сервис
        # базы в Compose остановлен.
        engine = make_engine("postgresql+psycopg://notes:secret-pw@db.invalid/notes")
        app.dependency_overrides[get_session_factory] = lambda: sessionmaker(engine)
        try:
            # Токен проверяется без базы, а пользователя ищут уже в ней — 503.
            yield TestClient(app, headers=auth_headers(uuid4()))
        finally:
            app.dependency_overrides.clear()
            engine.dispose()

    @pytest.mark.parametrize(
        ("method", "path", "body"),
        [
            ("GET", "/api/notes", None),
            ("GET", "/api/tags", None),
            ("POST", "/api/notes", {"title": "Новая"}),
        ],
    )
    def test_returns_503_without_connection_details(
        self,
        offline_client: TestClient,
        method: str,
        path: str,
        body: dict[str, str] | None,
    ) -> None:
        response = offline_client.request(method, path, json=body)

        assert response.status_code == 503
        assert response.json() == {"detail": "Database unavailable"}
        for secret in ("secret-pw", "db.invalid", "postgresql", "Traceback"):
            assert secret not in response.text

    def test_health_does_not_depend_on_database(
        self, offline_client: TestClient
    ) -> None:
        assert offline_client.get("/api/health").status_code == 200


def test_database_errors_do_not_carry_query_parameters(engine: Engine) -> None:
    # Текст ошибки базы уходит в лог сервера (обработчик 503 в app/main.py).
    # Сбой посреди INSERT пользователя иначе унёс бы туда хэш пароля.
    secret = "$argon2id$v=19$m=65536,t=3,p=4$not-a-real-hash"
    with engine.connect() as connection, pytest.raises(DBAPIError) as caught:
        connection.execute(
            text("SELECT 1 / (length(CAST(:secret AS text)) * 0)"), {"secret": secret}
        )

    assert "division by zero" in str(caught.value)
    assert secret not in str(caught.value)

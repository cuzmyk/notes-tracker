"""Изоляция: пользователь Б не видит, не получает, не правит, не удаляет
и не двигает записки пользователя А и не видит его теги.

Алиса — пользователь owner фикстуры client, ей принадлежат записки фикстуры
notes. Боб — второй пользователь со своим токеном. Чужая записка — 404, ровно
как несуществующая: ответ не выдаёт, что такая записка есть.
"""

from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.main import app
from app.positions import MIN_POSITION_GAP
from app.repository import NotesRepository
from app.schemas.notes import Note
from app.schemas.users import User
from tests.conftest import AddUser
from tests.factories import auth_headers, make_note

NOT_FOUND = {"detail": "Note not found"}
# Всё остальное под /api требует токен — проверяет test_every_other_route_needs_token.
PUBLIC_ROUTES = {"/api/health", "/api/auth/register", "/api/auth/login"}


@pytest.fixture
def notes() -> list[Note]:
    return [
        make_note(title="Алиса 1", tags=["работа"], position=1024),
        make_note(title="Алиса 2", tags=["дом"], position=2048),
    ]


@pytest.fixture
def alice_client(client: TestClient) -> TestClient:
    return client


@pytest.fixture
def alice_note(notes: list[Note]) -> str:
    return str(notes[0].id)


@pytest.fixture
def bob(add_user: AddUser) -> User:
    return add_user("bob@example.com")


@pytest.fixture
def bob_client(client: TestClient, bob: User) -> TestClient:
    return TestClient(app, headers=auth_headers(bob.id))


def titles(client: TestClient, query: str = "") -> list[str]:
    response = client.get(f"/api/notes{query}")
    assert response.status_code == 200
    return [note["title"] for note in response.json()]


def board(client: TestClient) -> list[dict[str, Any]]:
    return client.get("/api/notes").json()


def assert_same_as_missing(
    client: TestClient, method: str, path: str, foreign_id: str, **kw: Any
) -> None:
    """Чужая записка отвечает так же, как несуществующая: 404 и то же тело."""
    foreign = client.request(method, path.format(id=foreign_id), **kw)
    missing = client.request(method, path.format(id=uuid4()), **kw)
    assert foreign.status_code == missing.status_code == 404
    assert foreign.json() == missing.json() == NOT_FOUND


class TestList:
    def test_bob_does_not_see_alice_notes(self, bob_client: TestClient) -> None:
        assert titles(bob_client) == []

    def test_each_sees_only_own_notes(
        self, alice_client: TestClient, bob_client: TestClient
    ) -> None:
        bob_client.post("/api/notes", json={"title": "Боб"})

        assert titles(bob_client) == ["Боб"]
        assert titles(alice_client) == ["Алиса 1", "Алиса 2"]

    def test_tag_filter_does_not_reach_alice_notes(
        self, bob_client: TestClient
    ) -> None:
        assert titles(bob_client, "?tags=работа,дом") == []


class TestGet:
    def test_alice_note_is_404_for_bob(
        self, bob_client: TestClient, alice_note: str
    ) -> None:
        assert_same_as_missing(bob_client, "GET", "/api/notes/{id}", alice_note)

    def test_alice_still_gets_it(
        self, alice_client: TestClient, alice_note: str
    ) -> None:
        assert alice_client.get(f"/api/notes/{alice_note}").status_code == 200


class TestUpdate:
    def test_bob_cannot_change_alice_note(
        self, alice_client: TestClient, bob_client: TestClient, alice_note: str
    ) -> None:
        before = board(alice_client)

        assert_same_as_missing(
            bob_client, "PATCH", "/api/notes/{id}", alice_note, json={"title": "Взлом"}
        )
        assert board(alice_client) == before


class TestDelete:
    def test_bob_cannot_delete_alice_note(
        self, alice_client: TestClient, bob_client: TestClient, alice_note: str
    ) -> None:
        assert_same_as_missing(bob_client, "DELETE", "/api/notes/{id}", alice_note)
        assert titles(alice_client) == ["Алиса 1", "Алиса 2"]


class TestMove:
    def test_bob_cannot_move_alice_note(
        self,
        alice_client: TestClient,
        bob_client: TestClient,
        notes: list[Note],
    ) -> None:
        before = board(alice_client)
        body = {"prevId": str(notes[1].id), "nextId": None}

        assert_same_as_missing(
            bob_client, "POST", "/api/notes/{id}/move", str(notes[0].id), json=body
        )
        assert board(alice_client) == before

    def test_bob_cannot_change_status_of_alice_note(
        self, alice_client: TestClient, bob_client: TestClient, alice_note: str
    ) -> None:
        before = board(alice_client)
        body = {"status": "done", "prevId": None, "nextId": None}

        assert_same_as_missing(
            bob_client, "POST", "/api/notes/{id}/move", alice_note, json=body
        )
        assert board(alice_client) == before

    @pytest.mark.parametrize(
        "notes", [[make_note(title="Алиса", status="done", position=1024)]]
    )
    def test_column_counts_only_own_notes(
        self, alice_client: TestClient, bob_client: TestClient
    ) -> None:
        # В «Готово» у Алисы записка есть, у Боба колонка пуста: соседи не нужны.
        bob_note = bob_client.post("/api/notes", json={"title": "Боб"}).json()["id"]
        before = board(alice_client)

        response = bob_client.post(
            f"/api/notes/{bob_note}/move",
            json={"status": "done", "prevId": None, "nextId": None},
        )

        assert response.status_code == 200
        assert (response.json()["status"], response.json()["position"]) == (
            "done",
            1024,
        )
        assert board(alice_client) == before

    @pytest.mark.parametrize("field", ["prevId", "nextId"])
    def test_alice_note_cannot_be_neighbour_of_bob_note(
        self,
        alice_client: TestClient,
        bob_client: TestClient,
        alice_note: str,
        field: str,
    ) -> None:
        # Иначе по ответу можно было бы узнать, что такой id существует.
        bob_note = bob_client.post("/api/notes", json={"title": "Боб"}).json()["id"]
        bob_client.post("/api/notes", json={"title": "Боб 2"})
        before = board(alice_client), board(bob_client)
        body = {"prevId": None, "nextId": None, field: alice_note}

        response = bob_client.post(f"/api/notes/{bob_note}/move", json=body)

        assert response.status_code == 404
        assert response.json() == NOT_FOUND
        assert (board(alice_client), board(bob_client)) == before

    @pytest.mark.parametrize(
        "notes",
        [[make_note(title="Алиса 1", position=500.5), make_note(position=777.25)]],
    )
    def test_renumbering_touches_only_own_notes(
        self,
        alice_client: TestClient,
        bob_client: TestClient,
        bob: User,
        session_factory: sessionmaker[Session],
    ) -> None:
        a = make_note(title="A", position=1024)
        b = make_note(title="B", position=1024 + MIN_POSITION_GAP)
        c = make_note(title="C", position=3072)
        with session_factory() as session:
            NotesRepository(session).import_notes(bob.id, [a, b, c])
            session.commit()
        alice_before = board(alice_client)

        # Зазор между A и B исчерпан: перенумеровываются записки Боба, и только они.
        bob_client.post(
            f"/api/notes/{c.id}/move", json={"prevId": str(a.id), "nextId": str(b.id)}
        )

        assert [note["position"] for note in board(bob_client)] == [1024, 2048, 3072]
        assert board(alice_client) == alice_before


class TestCreate:
    def test_positions_count_among_own_notes(self, bob_client: TestClient) -> None:
        # У Алисы есть записка с позицией 1024, но у Боба доска пуста.
        response = bob_client.post("/api/notes", json={"title": "Первая"})

        assert response.json()["position"] == 1024

    @pytest.mark.parametrize(
        "notes", [[make_note(title="Алиса", status="review", position=4096)]]
    )
    def test_column_start_counts_among_own_notes(self, bob_client: TestClient) -> None:
        response = bob_client.post(
            "/api/notes", json={"title": "Первая", "status": "review"}
        )

        assert response.json()["position"] == 1024


class TestTags:
    def test_bob_does_not_see_alice_tags(self, bob_client: TestClient) -> None:
        assert bob_client.get("/api/tags").json() == []

    def test_same_tag_name_stays_private(
        self, alice_client: TestClient, bob_client: TestClient
    ) -> None:
        bob_client.post(
            "/api/notes", json={"title": "Боб", "tags": ["работа", "отпуск"]}
        )

        assert bob_client.get("/api/tags").json() == ["отпуск", "работа"]
        assert alice_client.get("/api/tags").json() == ["дом", "работа"]
        assert titles(bob_client, "?tags=работа") == ["Боб"]
        assert titles(alice_client, "?tags=работа") == ["Алиса 1"]


def protected_routes() -> list[tuple[str, str]]:
    """Все операции из схемы API, кроме публичных: так в проверку попадает
    и эндпоинт, который появится позже."""
    return sorted(
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        if path not in PUBLIC_ROUTES
        for method in operations
    )


def test_protected_routes_cover_notes_tags_and_me() -> None:
    paths = {path for _, path in protected_routes()}
    assert {"/api/notes", "/api/notes/{note_id}", "/api/tags", "/api/me"} <= paths


@pytest.mark.parametrize(("method", "path"), protected_routes())
def test_every_other_route_needs_token(
    anon_client: TestClient, notes: list[Note], method: str, path: str
) -> None:
    response = anon_client.request(
        method, path.replace("{note_id}", str(notes[0].id)), json={}
    )

    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert "Алиса" not in response.text

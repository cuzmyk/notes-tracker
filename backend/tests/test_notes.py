from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.positions import MIN_POSITION_GAP
from app.schemas.notes import Note
from tests.factories import CREATED_AT, FakeClock, iso, make_note

NOTE_KEYS = {
    "id",
    "title",
    "body",
    "tags",
    "status",
    "position",
    "createdAt",
    "updatedAt",
}


def titles(client: TestClient, query: str = "") -> list[str]:
    response = client.get(f"/api/notes{query}")
    assert response.status_code == 200
    return [note["title"] for note in response.json()]


def positions(client: TestClient) -> dict[str, float]:
    return {note["title"]: note["position"] for note in client.get("/api/notes").json()}


def error_fields(response: Any) -> list[list[str | int]]:
    return [error["loc"] for error in response.json()["detail"]]


def board(client: TestClient) -> dict[str, tuple[str, float]]:
    """Заголовок → (статус, позиция) для каждой записки."""
    return {
        note["title"]: (note["status"], note["position"])
        for note in client.get("/api/notes").json()
    }


# ---------- GET /api/notes ----------


class TestListNotes:
    @pytest.fixture
    def notes(self) -> list[Note]:
        return [
            make_note(title="Третья", position=3072),
            make_note(title="Первая", position=-1024),
            make_note(title="Вторая", position=1024.5),
        ]

    def test_sorted_by_position(self, client: TestClient) -> None:
        assert titles(client) == ["Первая", "Вторая", "Третья"]

    def test_fields_in_camel_case_and_nothing_extra(
        self, client: TestClient, notes: list[Note]
    ) -> None:
        first = client.get("/api/notes").json()[0]

        assert set(first) == NOTE_KEYS
        assert first["id"] == str(notes[1].id)
        assert first["status"] == "todo"
        assert first["createdAt"] == first["updatedAt"] == iso(CREATED_AT)

    @pytest.mark.parametrize(
        "notes",
        [
            [
                make_note(title="Готово", status="done", position=1024),
                make_note(title="К работе", status="todo", position=2048),
            ]
        ],
    )
    def test_all_statuses_in_one_list_by_position(self, client: TestClient) -> None:
        assert board(client) == {"Готово": ("done", 1024), "К работе": ("todo", 2048)}
        assert titles(client) == ["Готово", "К работе"]

    @pytest.mark.parametrize("notes", [[]])
    def test_empty_board(self, client: TestClient) -> None:
        assert client.get("/api/notes").json() == []


class TestTagFilter:
    """Те же случаи, что в frontend/src/features/filter.test.ts."""

    @pytest.fixture
    def notes(self) -> list[Note]:
        return [
            make_note(title="Работа", tags=["работа"]),
            make_note(title="Срочно", tags=["срочно"]),
            make_note(title="Оба", tags=["срочно", "работа"]),
            make_note(title="Дом", tags=["дом"]),
            make_note(title="Без тегов", tags=[]),
        ]

    def test_without_tags_returns_all(self, client: TestClient) -> None:
        assert titles(client) == ["Работа", "Срочно", "Оба", "Дом", "Без тегов"]
        assert titles(client, "?tags=") == titles(client)

    def test_one_tag_keeps_only_notes_with_it(self, client: TestClient) -> None:
        assert titles(client, "?tags=работа") == ["Работа", "Оба"]

    def test_two_tags_work_as_any_of(self, client: TestClient) -> None:
        assert titles(client, "?tags=работа,срочно") == ["Работа", "Срочно", "Оба"]

    def test_keeps_board_order(self, client: TestClient, notes: list[Note]) -> None:
        work, both = notes[0], notes[2]
        client.post(
            f"/api/notes/{both.id}/move", json={"prevId": None, "nextId": str(work.id)}
        )

        assert titles(client, "?tags=работа") == ["Оба", "Работа"]

    def test_unknown_tag_gives_empty_list(self, client: TestClient) -> None:
        assert titles(client, "?tags=отпуск") == []

    def test_note_without_tags_never_matches(self, client: TestClient) -> None:
        assert "Без тегов" not in titles(client, "?tags=дом,работа,срочно")

    def test_query_tags_are_trimmed_and_lowercased(self, client: TestClient) -> None:
        assert titles(client, "?tags= ДОМ ,,") == ["Дом"]


# ---------- GET /api/notes/{id} ----------


class TestGetNote:
    @pytest.fixture
    def notes(self) -> list[Note]:
        return [make_note(title="Одна", body="текст", tags=["дом"])]

    def test_returns_note_with_all_fields(
        self, client: TestClient, notes: list[Note]
    ) -> None:
        response = client.get(f"/api/notes/{notes[0].id}")

        assert response.status_code == 200
        assert response.json() == notes[0].model_dump(mode="json")
        assert set(response.json()) == NOTE_KEYS

    @pytest.mark.parametrize("bad_id", [str(uuid4()), "not-a-uuid"])
    def test_unknown_note_gives_404(self, client: TestClient, bad_id: str) -> None:
        response = client.get(f"/api/notes/{bad_id}")

        assert response.status_code == 404
        assert response.json() == {"detail": "Note not found"}


# ---------- POST /api/notes ----------


class TestCreateNote:
    @pytest.fixture
    def notes(self) -> list[Note]:
        return [make_note(title="Была", position=2048)]

    def test_returns_201_with_server_fields(
        self, client: TestClient, clock: FakeClock
    ) -> None:
        response = client.post("/api/notes", json={"title": "Новая", "body": "текст"})

        assert response.status_code == 201
        note = response.json()
        assert set(note) == NOTE_KEYS
        assert (note["title"], note["body"], note["tags"]) == ("Новая", "текст", [])
        assert note["createdAt"] == note["updatedAt"] == iso(clock.now)
        assert note["status"] == "todo"

    def test_goes_to_the_start_of_the_board(self, client: TestClient) -> None:
        note = client.post("/api/notes", json={"title": "Новая"}).json()

        assert note["position"] == 2048 - 1024
        assert titles(client) == ["Новая", "Была"]

    @pytest.mark.parametrize(
        "notes",
        [
            [
                make_note(title="Была", position=2048),
                make_note(title="Готовая", status="done", position=8192),
            ]
        ],
    )
    def test_goes_to_the_start_of_its_column(self, client: TestClient) -> None:
        note = client.post(
            "/api/notes", json={"title": "Новая", "status": "done"}
        ).json()

        assert (note["status"], note["position"]) == ("done", 8192 - 1024)
        assert board(client)["Была"] == ("todo", 2048)

    def test_in_empty_column_gets_1024(self, client: TestClient) -> None:
        note = client.post(
            "/api/notes", json={"title": "Новая", "status": "review"}
        ).json()

        assert (note["status"], note["position"]) == ("review", 1024)

    @pytest.mark.parametrize("notes", [[]])
    def test_on_empty_board_gets_1024(self, client: TestClient) -> None:
        assert (
            client.post("/api/notes", json={"title": "Первая"}).json()["position"]
            == 1024
        )

    def test_normalizes_title_and_tags(self, client: TestClient) -> None:
        note = client.post(
            "/api/notes",
            json={"title": "  Новая  ", "tags": [" Дом ", "дом", "РАБОТА"]},
        ).json()

        assert note["title"] == "Новая"
        assert note["tags"] == ["дом", "работа"]

    def test_ignores_server_fields_from_client(self, client: TestClient) -> None:
        sent = {
            "title": "Новая",
            "id": str(uuid4()),
            "position": 99,
            "createdAt": "2000-01-01T00:00:00Z",
        }
        note = client.post("/api/notes", json=sent).json()

        assert note["id"] != sent["id"]
        assert note["position"] == 1024
        assert note["createdAt"] != sent["createdAt"]

    @pytest.mark.parametrize(
        ("payload", "field"),
        [
            ({"title": "   "}, ["body", "title"]),
            ({"body": "без заголовка"}, ["body", "title"]),
            ({"title": "я" * 121}, ["body", "title"]),
            ({"title": "Т", "body": "я" * 5001}, ["body", "body"]),
            ({"title": "Т", "tags": [f"т{i}" for i in range(11)]}, ["body", "tags"]),
            ({"title": "Т", "tags": ["дом", "я" * 31]}, ["body", "tags", 1]),
            ({"title": "Т", "status": "later"}, ["body", "status"]),
            ({"title": "Т", "status": None}, ["body", "status"]),
        ],
    )
    def test_invalid_data_gives_422_with_field_path(
        self, client: TestClient, payload: dict[str, Any], field: list[str | int]
    ) -> None:
        response = client.post("/api/notes", json=payload)

        assert response.status_code == 422
        assert error_fields(response) == [field]
        assert titles(client) == ["Была"]

    def test_not_json_gives_422(self, client: TestClient) -> None:
        response = client.post(
            "/api/notes",
            content="title=Т",
            headers={"Content-Type": "application/json"},
        )
        assert response.status_code == 422


# ---------- PATCH /api/notes/{id} ----------


class TestUpdateNote:
    @pytest.fixture
    def notes(self) -> list[Note]:
        return [make_note(title="Старый", body="текст", tags=["дом"], position=1024)]

    @pytest.fixture
    def note_id(self, notes: list[Note]) -> str:
        return str(notes[0].id)

    def test_changes_sent_fields_and_updated_at_only(
        self, client: TestClient, note_id: str, clock: FakeClock
    ) -> None:
        response = client.patch(f"/api/notes/{note_id}", json={"title": " Новый "})

        assert response.status_code == 200
        note = response.json()
        assert (note["title"], note["body"], note["tags"]) == (
            "Новый",
            "текст",
            ["дом"],
        )
        assert note["updatedAt"] == iso(clock.now)
        assert note["createdAt"] == iso(CREATED_AT)
        assert note["position"] == 1024

    def test_change_is_visible_in_list(self, client: TestClient, note_id: str) -> None:
        client.patch(f"/api/notes/{note_id}", json={"tags": ["Работа", "работа"]})

        assert client.get("/api/notes").json()[0]["tags"] == ["работа"]

    def test_same_values_do_not_touch_updated_at(
        self, client: TestClient, note_id: str
    ) -> None:
        note = client.patch(
            f"/api/notes/{note_id}", json={"title": "Старый", "tags": ["ДОМ"]}
        ).json()

        assert note["updatedAt"] == iso(CREATED_AT)

    def test_status_is_not_applied(
        self, client: TestClient, note_id: str, clock: FakeClock
    ) -> None:
        # Статус меняет только перемещение (docs/adr/0005).
        clock.advance()
        note = client.patch(f"/api/notes/{note_id}", json={"status": "done"}).json()

        assert note["status"] == "todo"
        assert note["updatedAt"] == iso(CREATED_AT)

    @pytest.mark.parametrize("bad_id", [str(uuid4()), "not-a-uuid"])
    def test_unknown_note_gives_404(self, client: TestClient, bad_id: str) -> None:
        response = client.patch(f"/api/notes/{bad_id}", json={"title": "Т"})

        assert response.status_code == 404
        assert response.json() == {"detail": "Note not found"}

    @pytest.mark.parametrize(
        ("payload", "field"),
        [
            ({"title": ""}, ["body", "title"]),
            ({"title": None}, ["body", "title"]),
            ({"tags": ["я" * 31]}, ["body", "tags", 0]),
        ],
    )
    def test_invalid_data_gives_422_and_changes_nothing(
        self,
        client: TestClient,
        note_id: str,
        payload: dict[str, Any],
        field: list[str | int],
    ) -> None:
        response = client.patch(f"/api/notes/{note_id}", json=payload)

        assert response.status_code == 422
        assert error_fields(response) == [field]
        assert titles(client) == ["Старый"]


# ---------- DELETE /api/notes/{id} ----------


class TestDeleteNote:
    @pytest.fixture
    def notes(self) -> list[Note]:
        return [make_note(title="Удаляемая"), make_note(title="Остаётся")]

    def test_returns_204_without_body_and_removes_note(
        self, client: TestClient, notes: list[Note]
    ) -> None:
        response = client.delete(f"/api/notes/{notes[0].id}")

        assert response.status_code == 204
        assert response.content == b""
        assert titles(client) == ["Остаётся"]

    def test_second_delete_gives_404(
        self, client: TestClient, notes: list[Note]
    ) -> None:
        client.delete(f"/api/notes/{notes[0].id}")
        response = client.delete(f"/api/notes/{notes[0].id}")

        assert response.status_code == 404
        assert response.json() == {"detail": "Note not found"}

    @pytest.mark.parametrize("bad_id", [str(uuid4()), "not-a-uuid"])
    def test_unknown_note_gives_404(self, client: TestClient, bad_id: str) -> None:
        assert client.delete(f"/api/notes/{bad_id}").status_code == 404
        assert titles(client) == ["Удаляемая", "Остаётся"]


# ---------- POST /api/notes/{id}/move ----------


class TestMoveNote:
    @pytest.fixture
    def notes(self) -> list[Note]:
        return [
            make_note(title="A", position=1024),
            make_note(title="B", position=2048),
            make_note(title="C", position=3072),
        ]

    @pytest.fixture
    def ids(self, notes: list[Note]) -> dict[str, str]:
        return {note.title: str(note.id) for note in notes}

    def move(
        self,
        client: TestClient,
        ids: dict[str, str],
        title: str,
        prev: str | None,
        next_: str | None,
    ) -> Any:
        body = {"prevId": prev and ids[prev], "nextId": next_ and ids[next_]}
        return client.post(f"/api/notes/{ids[title]}/move", json=body)

    def test_between_neighbours_takes_average_and_moves_only_one_note(
        self, client: TestClient, ids: dict[str, str]
    ) -> None:
        response = self.move(client, ids, "A", "B", "C")

        assert response.status_code == 200
        assert response.json()["position"] == 2560
        assert titles(client) == ["B", "A", "C"]
        assert positions(client) == {"B": 2048, "A": 2560, "C": 3072}

    def test_to_start_and_to_end(self, client: TestClient, ids: dict[str, str]) -> None:
        assert self.move(client, ids, "C", None, "A").json()["position"] == 0
        assert self.move(client, ids, "C", "B", None).json()["position"] == 2048 + 1024
        assert titles(client) == ["A", "B", "C"]

    def test_does_not_touch_updated_at(
        self, client: TestClient, ids: dict[str, str], clock: FakeClock
    ) -> None:
        clock.advance()
        note = self.move(client, ids, "A", "C", None).json()

        assert note["updatedAt"] == iso(CREATED_AT)

    @pytest.mark.parametrize(
        "notes",
        [
            [
                make_note(title="A", position=1024),
                make_note(title="B", position=1024 + MIN_POSITION_GAP),
                make_note(title="C", position=3072),
            ]
        ],
    )
    def test_exhausted_gap_renumbers_column_in_new_order(
        self, client: TestClient, ids: dict[str, str]
    ) -> None:
        note = self.move(client, ids, "C", "A", "B").json()

        assert note["position"] == 2048
        assert titles(client) == ["A", "C", "B"]
        assert positions(client) == {"A": 1024, "C": 2048, "B": 3072}

    def test_unknown_note_gives_404(
        self, client: TestClient, ids: dict[str, str]
    ) -> None:
        response = client.post(
            f"/api/notes/{uuid4()}/move", json={"prevId": None, "nextId": ids["A"]}
        )

        assert response.status_code == 404
        assert response.json() == {"detail": "Note not found"}

    @pytest.mark.parametrize("field", ["prevId", "nextId"])
    def test_unknown_neighbour_gives_404(
        self, client: TestClient, ids: dict[str, str], field: str
    ) -> None:
        body = {"prevId": None, "nextId": None, field: str(uuid4())}
        response = client.post(f"/api/notes/{ids['A']}/move", json=body)

        assert response.status_code == 404
        assert titles(client) == ["A", "B", "C"]

    @pytest.mark.parametrize(
        ("prev", "next_", "field"),
        [
            ("A", None, "prevId"),
            (None, "A", "nextId"),
            ("C", "B", "nextId"),
            (None, None, "nextId"),
        ],
    )
    def test_contradictory_neighbours_give_422(
        self,
        client: TestClient,
        ids: dict[str, str],
        prev: str | None,
        next_: str | None,
        field: str,
    ) -> None:
        response = self.move(client, ids, "A", prev, next_)

        assert response.status_code == 422
        assert error_fields(response) == [["body", field]]
        assert titles(client) == ["A", "B", "C"]

    @pytest.mark.parametrize(
        ("body", "field"),
        [
            ({"prevId": None}, ["body", "nextId"]),
            ({"prevId": "abc", "nextId": None}, ["body", "prevId"]),
        ],
    )
    def test_invalid_body_gives_422(
        self,
        client: TestClient,
        ids: dict[str, str],
        body: dict[str, Any],
        field: list[str],
    ) -> None:
        response = client.post(f"/api/notes/{ids['A']}/move", json=body)

        assert response.status_code == 422
        assert error_fields(response) == [field]

    @pytest.mark.parametrize("notes", [[make_note(title="Одна", position=4096)]])
    def test_single_note_may_be_moved_with_both_neighbours_null(
        self, client: TestClient, notes: list[Note]
    ) -> None:
        response = client.post(
            f"/api/notes/{notes[0].id}/move", json={"prevId": None, "nextId": None}
        )

        assert response.status_code == 200
        assert response.json()["position"] == 1024


class TestMoveBetweenColumns:
    """Смена статуса перемещением: соседи — из целевой колонки (docs/adr/0005)."""

    @pytest.fixture
    def notes(self) -> list[Note]:
        return [
            make_note(title="A", position=1024),
            make_note(title="B", position=2048),
            make_note(title="X", status="done", position=1536),
            make_note(title="Y", status="done", position=4096),
        ]

    @pytest.fixture
    def ids(self, notes: list[Note]) -> dict[str, str]:
        return {note.title: str(note.id) for note in notes}

    def move(
        self,
        client: TestClient,
        ids: dict[str, str],
        title: str,
        status: str | None,
        prev: str | None,
        next_: str | None,
    ) -> Any:
        body: dict[str, Any] = {
            "prevId": prev and ids[prev],
            "nextId": next_ and ids[next_],
        }
        if status is not None:
            body["status"] = status
        return client.post(f"/api/notes/{ids[title]}/move", json=body)

    def test_between_neighbours_of_another_column(
        self, client: TestClient, ids: dict[str, str], clock: FakeClock
    ) -> None:
        clock.advance()
        response = self.move(client, ids, "A", "done", "X", "Y")

        assert response.status_code == 200
        note = response.json()
        assert (note["status"], note["position"]) == ("done", (1536 + 4096) / 2)
        # Дата изменения — только для правки содержимого.
        assert note["updatedAt"] == iso(CREATED_AT)
        assert board(client) == {
            "A": ("done", 2816),
            "B": ("todo", 2048),
            "X": ("done", 1536),
            "Y": ("done", 4096),
        }

    def test_to_start_and_end_of_another_column(
        self, client: TestClient, ids: dict[str, str]
    ) -> None:
        assert self.move(client, ids, "A", "done", None, "X").json()["position"] == 512
        assert self.move(client, ids, "B", "done", "Y", None).json()["position"] == 5120

    def test_to_empty_column_with_both_neighbours_null(
        self, client: TestClient, ids: dict[str, str]
    ) -> None:
        note = self.move(client, ids, "A", "review", None, None).json()

        assert (note["status"], note["position"]) == ("review", 1024)

    def test_last_note_of_column_may_move_with_both_neighbours_null(
        self, client: TestClient, ids: dict[str, str]
    ) -> None:
        # В «Готово» две записки; после переноса X в «На проверке» Y там одна.
        self.move(client, ids, "X", "review", None, None)

        response = self.move(client, ids, "Y", None, None, None)

        assert response.status_code == 200
        assert board(client)["Y"] == ("done", 1024)

    def test_without_status_stays_in_its_column(
        self, client: TestClient, ids: dict[str, str]
    ) -> None:
        note = self.move(client, ids, "Y", None, None, "X").json()

        assert (note["status"], note["position"]) == ("done", 512)

    @pytest.mark.parametrize(
        ("status", "prev", "next_", "field"),
        [
            ("done", "B", None, "prevId"),
            ("done", None, "B", "nextId"),
            (None, "X", None, "prevId"),
            ("done", None, None, "nextId"),
            ("todo", None, None, "nextId"),
        ],
    )
    def test_neighbours_outside_target_column_give_422(
        self,
        client: TestClient,
        ids: dict[str, str],
        status: str | None,
        prev: str | None,
        next_: str | None,
        field: str,
    ) -> None:
        before = board(client)

        response = self.move(client, ids, "A", status, prev, next_)

        assert response.status_code == 422
        assert error_fields(response) == [["body", field]]
        assert board(client) == before

    def test_unknown_status_gives_422(
        self, client: TestClient, ids: dict[str, str]
    ) -> None:
        response = client.post(
            f"/api/notes/{ids['A']}/move",
            json={"status": "later", "prevId": None, "nextId": ids["X"]},
        )

        assert response.status_code == 422
        assert error_fields(response) == [["body", "status"]]

    @pytest.mark.parametrize(
        "notes",
        [
            [
                make_note(title="A", position=1024.5),
                # Не кратна 1024: перенумерация всей доски сдвинула бы её.
                make_note(title="B", position=9000),
                make_note(title="X", status="done", position=1024),
                make_note(title="Y", status="done", position=1024 + MIN_POSITION_GAP),
            ]
        ],
    )
    def test_exhausted_gap_renumbers_only_target_column(
        self, client: TestClient, ids: dict[str, str]
    ) -> None:
        note = self.move(client, ids, "A", "done", "X", "Y").json()

        assert note["position"] == 2048
        assert board(client) == {
            "X": ("done", 1024),
            "A": ("done", 2048),
            "Y": ("done", 3072),
            "B": ("todo", 9000),
        }

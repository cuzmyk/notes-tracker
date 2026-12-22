import pytest
from fastapi.testclient import TestClient

from app.schemas.notes import Note
from tests.factories import make_note


@pytest.fixture
def notes() -> list[Note]:
    return [
        make_note(tags=["работа", "срочно"]),
        make_note(tags=["дом", "работа"]),
        make_note(tags=["ёлка", "яблоко", "ель"]),
        make_note(tags=[]),
    ]


def test_lists_all_tags_once_sorted_by_code_point(client: TestClient) -> None:
    response = client.get("/api/tags")

    assert response.status_code == 200
    assert response.json() == ["дом", "ель", "работа", "срочно", "яблоко", "ёлка"]


def test_follows_changes_of_notes(client: TestClient) -> None:
    client.post("/api/notes", json={"title": "Новая", "tags": ["отпуск"]})

    assert "отпуск" in client.get("/api/tags").json()


@pytest.mark.parametrize("notes", [[]])
def test_empty_board_has_no_tags(client: TestClient) -> None:
    assert client.get("/api/tags").json() == []

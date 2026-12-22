from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas.notes import Note
from app.store import NoteStore, get_note_store
from tests.factories import FakeClock


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def notes() -> list[Note]:
    """Начальные записки для хранилища; тест может переопределить фикстуру."""
    return []


@pytest.fixture
def store(notes: list[Note], clock: FakeClock) -> NoteStore:
    return NoteStore(notes, clock=clock)


@pytest.fixture
def client(store: NoteStore) -> Iterator[TestClient]:
    app.dependency_overrides[get_note_store] = lambda: store
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()

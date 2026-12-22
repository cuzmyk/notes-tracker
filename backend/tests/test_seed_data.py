import json
from typing import Any

import pytest
from sqlalchemy.orm import Session

from app.repository import NotesRepository
from app.schemas.notes import Note
from app.seed import SEED_PATH, seed
from tests.factories import make_note

# Начальные данные бэка (раньше — моки фронта) по docs/contract.md.

RAW: list[dict[str, Any]] = json.loads(SEED_PATH.read_text(encoding="utf-8"))


def test_has_20_notes_with_unique_ids() -> None:
    assert len(RAW) == 20
    assert len({note["id"] for note in RAW}) == 20


@pytest.mark.parametrize("raw", RAW, ids=[note["id"] for note in RAW])
def test_each_note_passes_schema_unchanged(raw: dict[str, Any]) -> None:
    note = Note.model_validate(raw)

    # Схема ничего не нормализовала: данные уже по контракту, лишних полей нет.
    assert note.model_dump(mode="json") == raw
    assert note.id.version == 4
    assert note.updated_at >= note.created_at


def test_positions_are_1024_steps_without_repeats() -> None:
    positions = sorted(note["position"] for note in RAW)
    assert positions == [(index + 1) * 1024 for index in range(20)]


def test_has_6_to_8_distinct_tags() -> None:
    assert 6 <= len({tag for note in RAW for tag in note["tags"]}) <= 8


def test_covers_edge_cases() -> None:
    assert any(note["body"] == "" for note in RAW)
    assert any(len(note["title"]) == 120 for note in RAW)
    assert any(note["tags"] == [] for note in RAW)
    assert any(len(note["tags"]) == 8 for note in RAW)
    assert any(len(note["body"].split("\n\n")) >= 3 for note in RAW)


def test_seed_fills_empty_database_as_is(db: Session) -> None:
    assert seed(db) == 20

    stored = [note.model_dump(mode="json") for note in NotesRepository(db).list_notes()]
    # Все поля, порядок тегов и формат дат пережили запись в базу.
    assert stored == sorted(RAW, key=lambda note: note["position"])


def test_second_seed_changes_nothing(db: Session) -> None:
    seed(db)

    assert seed(db) == 0
    assert len(NotesRepository(db).list_notes()) == 20


def test_seed_skips_database_with_notes(db: Session) -> None:
    NotesRepository(db).import_notes([make_note(title="Своя")])

    assert seed(db) == 0
    assert [note.title for note in NotesRepository(db).list_notes()] == ["Своя"]

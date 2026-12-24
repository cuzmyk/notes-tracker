import json
from typing import Any

import pytest
from sqlalchemy.orm import Session

from app.models import UserRow
from app.repository import NotesRepository
from app.schemas.notes import NOTE_STATUSES, Note
from app.schemas.users import User
from app.security import verify_password
from app.seed import DEMO_EMAIL, SEED_PATH, seed
from app.users import UsersRepository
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


def test_fills_every_column() -> None:
    # Свежая база показывает канбан, а не одну колонку (docs/adr/0005).
    assert {note["status"] for note in RAW} == set(NOTE_STATUSES)


def test_has_6_to_8_distinct_tags() -> None:
    assert 6 <= len({tag for note in RAW for tag in note["tags"]}) <= 8


def test_covers_edge_cases() -> None:
    assert any(note["body"] == "" for note in RAW)
    assert any(len(note["title"]) == 120 for note in RAW)
    assert any(note["tags"] == [] for note in RAW)
    assert any(len(note["tags"]) == 8 for note in RAW)
    assert any(len(note["body"].split("\n\n")) >= 3 for note in RAW)


@pytest.fixture
def demo(db: Session) -> UserRow:
    """Служебный пользователь из миграции: тестовую базу тоже строят миграции."""
    user = UsersRepository(db).get_by_email(DEMO_EMAIL)
    assert user is not None
    return user


DEMO_PASSWORD = "demo-password-1"


def demo_notes(db: Session, demo: UserRow) -> list[dict[str, Any]]:
    notes = NotesRepository(db).list_notes(demo.id)
    return [note.model_dump(mode="json") for note in notes]


def test_migration_creates_demo_who_cannot_log_in(demo: UserRow) -> None:
    assert demo.password_hash is None


def test_seed_fills_demo_board_as_is(db: Session, demo: UserRow) -> None:
    assert seed(db, DEMO_PASSWORD) == 20

    # Все поля, порядок тегов и формат дат пережили запись в базу.
    assert demo_notes(db, demo) == sorted(RAW, key=lambda note: note["position"])


def test_seed_sets_demo_password_as_argon2_hash(db: Session, demo: UserRow) -> None:
    seed(db, DEMO_PASSWORD)

    assert demo.password_hash is not None
    assert demo.password_hash.startswith("$argon2id$")
    assert verify_password(DEMO_PASSWORD, demo.password_hash)


def test_second_seed_adds_nothing_but_follows_new_password(
    db: Session, demo: UserRow
) -> None:
    seed(db, DEMO_PASSWORD)

    assert seed(db, "another-password") == 0
    assert len(demo_notes(db, demo)) == 20
    assert verify_password("another-password", demo.password_hash)
    assert not verify_password(DEMO_PASSWORD, demo.password_hash)


def test_seed_skips_demo_with_notes(db: Session, demo: UserRow) -> None:
    NotesRepository(db).import_notes(demo.id, [make_note(title="Своя")])

    assert seed(db, DEMO_PASSWORD) == 0
    assert [note["title"] for note in demo_notes(db, demo)] == ["Своя"]


def test_seed_ignores_notes_of_other_users(
    db: Session, demo: UserRow, owner: User
) -> None:
    NotesRepository(db).import_notes(owner.id, [make_note(title="Чужая")])

    assert seed(db, DEMO_PASSWORD) == 20
    assert [note.title for note in NotesRepository(db).list_notes(owner.id)] == [
        "Чужая"
    ]

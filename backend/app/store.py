"""Хранилище записок в памяти процесса.

Эндпоинты получают его через Depends(get_note_store); в тестах зависимость подменяется
через app.dependency_overrides. Данные живут до перезапуска процесса.
"""

from collections.abc import Callable, Collection, Iterable
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path
from threading import Lock
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import Depends
from pydantic import TypeAdapter

from app.positions import POSITION_STEP, position_between, renumbered_positions
from app.schemas.notes import Note, NoteCreate, NoteUpdate

SEED_PATH = Path(__file__).parent / "data" / "notes.json"


class NoteNotFoundError(Exception):
    """Нет записки или соседа, названного при перемещении."""


class InvalidMoveError(Exception):
    """Соседи при перемещении заданы противоречиво; field — поле запроса в camelCase."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field
        self.message = message


def utc_now() -> datetime:
    """Текущее время в UTC с точностью до секунды — как даты в начальных данных."""
    return datetime.now(UTC).replace(microsecond=0)


class NoteStore:
    def __init__(
        self,
        notes: Iterable[Note] = (),
        clock: Callable[[], datetime] = utc_now,
    ) -> None:
        self._notes: dict[UUID, Note] = {
            note.id: note.model_copy(deep=True) for note in notes
        }
        self._clock = clock
        self._lock = Lock()

    def list_notes(self, tags: Collection[str] = ()) -> list[Note]:
        """Записки по position; с тегами — «любой из выбранных»."""
        with self._lock:
            notes = self._ordered()
        if tags:
            selected = set(tags)
            notes = [note for note in notes if selected.intersection(note.tags)]
        return [note.model_copy(deep=True) for note in notes]

    def list_tags(self) -> list[str]:
        """Все теги без повторов, по кодам символов (docs/contract.md)."""
        with self._lock:
            return sorted({tag for note in self._notes.values() for tag in note.tags})

    def create(self, data: NoteCreate) -> Note:
        with self._lock:
            ordered = self._ordered()
            position = position_between(None, ordered[0].position if ordered else None)
            now = self._clock()
            note = Note(
                id=uuid4(),
                title=data.title,
                body=data.body,
                tags=data.tags,
                position=POSITION_STEP if position is None else position,
                created_at=now,
                updated_at=now,
            )
            self._notes[note.id] = note
            return note.model_copy(deep=True)

    def update(self, note_id: str, patch: NoteUpdate) -> Note:
        """Меняет присланные поля; updatedAt — только при настоящем изменении."""
        changes = patch.model_dump(exclude_unset=True, by_alias=False)
        with self._lock:
            current = self._get(note_id)
            if any(
                getattr(current, field) != value for field, value in changes.items()
            ):
                current = current.model_copy(
                    update={**changes, "updated_at": self._clock()}
                )
                self._notes[current.id] = current
            return current.model_copy(deep=True)

    def delete(self, note_id: str) -> None:
        with self._lock:
            del self._notes[self._get(note_id).id]

    def move(self, note_id: str, prev_id: UUID | None, next_id: UUID | None) -> Note:
        """Ставит записку между соседями; updatedAt не меняется (docs/contract.md)."""
        with self._lock:
            moving = self._get(note_id)
            if moving.id in (prev_id, next_id):
                field = "prevId" if prev_id == moving.id else "nextId"
                raise InvalidMoveError(field, "A note cannot be its own neighbour")
            prev = self._neighbour(prev_id)
            next_ = self._neighbour(next_id)
            self._check_neighbours(prev, next_)

            position = position_between(
                prev.position if prev else None, next_.position if next_ else None
            )
            if position is not None:
                self._notes[moving.id] = moving.model_copy(
                    update={"position": position}
                )
            else:
                # Зазор исчерпан: перенумеровать все записки в новом порядке.
                others = [note for note in self._ordered() if note.id != moving.id]
                insert_at = (
                    [note.id for note in others].index(prev.id) + 1 if prev else 0
                )
                ordered = [*others[:insert_at], moving, *others[insert_at:]]
                positions = renumbered_positions(len(ordered))
                for note, new_position in zip(ordered, positions, strict=True):
                    self._notes[note.id] = note.model_copy(
                        update={"position": new_position}
                    )
            return self._notes[moving.id].model_copy(deep=True)

    def _check_neighbours(self, prev: Note | None, next_: Note | None) -> None:
        if prev is None and next_ is None and len(self._notes) > 1:
            # Оба края сразу — это пустая доска; при других записках место не задано.
            raise InvalidMoveError(
                "nextId", "At least one neighbour is required on a non-empty board"
            )
        if prev is not None and next_ is not None and prev.position >= next_.position:
            raise InvalidMoveError(
                "nextId", "nextId must come after prevId on the board"
            )

    def _ordered(self) -> list[Note]:
        # id — последний ключ, чтобы порядок был однозначным при равных позициях.
        return sorted(
            self._notes.values(),
            key=lambda note: (note.position, note.created_at, str(note.id)),
        )

    def _get(self, note_id: str) -> Note:
        try:
            key = UUID(note_id)
        except ValueError:
            raise NoteNotFoundError from None
        note = self._notes.get(key)
        if note is None:
            raise NoteNotFoundError
        return note

    def _neighbour(self, note_id: UUID | None) -> Note | None:
        if note_id is None:
            return None
        note = self._notes.get(note_id)
        if note is None:
            raise NoteNotFoundError
        return note


def load_seed_notes(path: Path = SEED_PATH) -> list[Note]:
    return TypeAdapter(list[Note]).validate_json(path.read_bytes())


@lru_cache
def get_note_store() -> NoteStore:
    """Одно хранилище на процесс; после перезапуска данные снова из notes.json."""
    return NoteStore(load_seed_notes())


NoteStoreDep = Annotated[NoteStore, Depends(get_note_store)]

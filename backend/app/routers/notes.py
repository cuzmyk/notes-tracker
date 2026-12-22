"""Ресурс /api/notes — таблица эндпоинтов в docs/contract.md."""

from typing import Annotated

from fastapi import APIRouter, Query, status

from app.schemas.errors import NOT_FOUND_RESPONSE
from app.schemas.notes import MoveRequest, Note, NoteCreate, NoteUpdate
from app.store import NoteStoreDep

router = APIRouter(prefix="/api/notes", tags=["notes"])


def parse_tags(raw: str | None) -> list[str]:
    """«a, B,,c» → ["a", "b", "c"]: те же обрезка и регистр, что у тегов записки."""
    if raw is None:
        return []
    return [tag for part in raw.split(",") if (tag := part.strip().lower())]


@router.get("", response_model=list[Note])
def list_notes(
    store: NoteStoreDep,
    tags: Annotated[
        str | None,
        Query(description="Теги через запятую; видна записка с любым из них"),
    ] = None,
) -> list[Note]:
    return store.list_notes(parse_tags(tags))


@router.get("/{note_id}", response_model=Note, responses=NOT_FOUND_RESPONSE)
def get_note(note_id: str, store: NoteStoreDep) -> Note:
    return store.get(note_id)


@router.post("", response_model=Note, status_code=status.HTTP_201_CREATED)
def create_note(data: NoteCreate, store: NoteStoreDep) -> Note:
    return store.create(data)


@router.patch("/{note_id}", response_model=Note, responses=NOT_FOUND_RESPONSE)
def update_note(note_id: str, patch: NoteUpdate, store: NoteStoreDep) -> Note:
    return store.update(note_id, patch)


@router.delete(
    "/{note_id}",
    response_model=None,
    status_code=status.HTTP_204_NO_CONTENT,
    responses=NOT_FOUND_RESPONSE,
)
def delete_note(note_id: str, store: NoteStoreDep) -> None:
    store.delete(note_id)


@router.post("/{note_id}/move", response_model=Note, responses=NOT_FOUND_RESPONSE)
def move_note(note_id: str, move: MoveRequest, store: NoteStoreDep) -> Note:
    return store.move(note_id, move.prev_id, move.next_id)

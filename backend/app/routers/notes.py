"""Ресурс /api/notes — таблица эндпоинтов в docs/contract.md.

Только для вошедших: get_current_user подключён на уровне роутера, поэтому
любой новый эндпоинт здесь без токена тоже получит 401. Пользователь передаётся
в каждый метод хранилища — записки чужих пользователей для него не существуют.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.auth import CurrentUserDep, get_current_user
from app.schemas.errors import NOT_FOUND_RESPONSE, UNAUTHORIZED_RESPONSE
from app.schemas.notes import MoveRequest, Note, NoteCreate, NoteUpdate
from app.store import NoteStoreDep

router = APIRouter(
    prefix="/api/notes",
    tags=["notes"],
    dependencies=[Depends(get_current_user)],
    responses=UNAUTHORIZED_RESPONSE,
)


def parse_tags(raw: str | None) -> list[str]:
    """«a, B,,c» → ["a", "b", "c"]: те же обрезка и регистр, что у тегов записки."""
    if raw is None:
        return []
    return [tag for part in raw.split(",") if (tag := part.strip().lower())]


@router.get("", response_model=list[Note])
def list_notes(
    store: NoteStoreDep,
    user: CurrentUserDep,
    tags: Annotated[
        str | None,
        Query(description="Теги через запятую; видна записка с любым из них"),
    ] = None,
) -> list[Note]:
    return store.list_notes(user.id, parse_tags(tags))


@router.get("/{note_id}", response_model=Note, responses=NOT_FOUND_RESPONSE)
def get_note(note_id: str, store: NoteStoreDep, user: CurrentUserDep) -> Note:
    return store.get(user.id, note_id)


@router.post("", response_model=Note, status_code=status.HTTP_201_CREATED)
def create_note(data: NoteCreate, store: NoteStoreDep, user: CurrentUserDep) -> Note:
    return store.create(user.id, data)


@router.patch("/{note_id}", response_model=Note, responses=NOT_FOUND_RESPONSE)
def update_note(
    note_id: str, patch: NoteUpdate, store: NoteStoreDep, user: CurrentUserDep
) -> Note:
    return store.update(user.id, note_id, patch)


@router.delete(
    "/{note_id}",
    response_model=None,
    status_code=status.HTTP_204_NO_CONTENT,
    responses=NOT_FOUND_RESPONSE,
)
def delete_note(note_id: str, store: NoteStoreDep, user: CurrentUserDep) -> None:
    store.delete(user.id, note_id)


@router.post("/{note_id}/move", response_model=Note, responses=NOT_FOUND_RESPONSE)
def move_note(
    note_id: str, move: MoveRequest, store: NoteStoreDep, user: CurrentUserDep
) -> Note:
    return store.move(user.id, note_id, move.prev_id, move.next_id, move.status)

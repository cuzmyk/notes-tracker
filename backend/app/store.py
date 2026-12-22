"""Зависимость хранилища для роутеров: репозиторий записок над сессией запроса.

Роутеры знают только NoteStoreDep; где лежат данные — дело этого модуля.
В тестах подменяются get_session_factory (тестовая база) и get_clock.
"""

from typing import Annotated

from fastapi import Depends

from app.db import SessionDep
from app.repository import Clock, NotesRepository, utc_now


def get_clock() -> Clock:
    return utc_now


def get_note_store(
    session: SessionDep, clock: Annotated[Clock, Depends(get_clock)]
) -> NotesRepository:
    return NotesRepository(session, clock=clock)


NoteStoreDep = Annotated[NotesRepository, Depends(get_note_store)]

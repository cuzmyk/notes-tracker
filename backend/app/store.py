"""Зависимости хранилища для роутеров: репозитории записок и пользователей
над сессией запроса.

Роутеры знают только NoteStoreDep и UsersDep; где лежат данные — дело этого
модуля. В тестах подменяются get_session_factory (тестовая база) и get_clock.
"""

from typing import Annotated

from fastapi import Depends

from app.db import SessionDep
from app.repository import Clock, NotesRepository, utc_now
from app.users import UsersRepository


def get_clock() -> Clock:
    return utc_now


ClockDep = Annotated[Clock, Depends(get_clock)]


def get_note_store(session: SessionDep, clock: ClockDep) -> NotesRepository:
    return NotesRepository(session, clock=clock)


def get_users(session: SessionDep, clock: ClockDep) -> UsersRepository:
    return UsersRepository(session, clock=clock)


NoteStoreDep = Annotated[NotesRepository, Depends(get_note_store)]
UsersDep = Annotated[UsersRepository, Depends(get_users)]

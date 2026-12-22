"""Схемы записки — исполняемая версия docs/contract.md."""

from typing import Annotated, Any, Self
from uuid import UUID

from pydantic import (
    AfterValidator,
    AwareDatetime,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.schemas.base import CamelModel

TITLE_MAX_LENGTH = 120
BODY_MAX_LENGTH = 5000
TAGS_MAX_COUNT = 10
TAG_MAX_LENGTH = 30


def unique_tags(tags: list[str]) -> list[str]:
    """Убирает дубли, сохраняя порядок первых вхождений; лимит считается после этого."""
    result = list(dict.fromkeys(tags))
    if len(result) > TAGS_MAX_COUNT:
        raise ValueError(f"At most {TAGS_MAX_COUNT} unique tags allowed")
    return result


# Длина строк в Python — в символах Unicode, как требует контракт.
Title = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=TITLE_MAX_LENGTH),
]
Body = Annotated[str, StringConstraints(max_length=BODY_MAX_LENGTH)]
Tag = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, to_lower=True, min_length=1, max_length=TAG_MAX_LENGTH
    ),
]
Tags = Annotated[list[Tag], AfterValidator(unique_tags)]


class NoteCreate(CamelModel):
    """Тело создания; присланные поля сервера (id, даты, position) не применяются."""

    title: Title
    body: Body = ""
    tags: Tags = Field(default_factory=list)


class NoteUpdate(CamelModel):
    """Частичная правка: можно не присылать поле, но нельзя прислать null."""

    title: Title | None = None
    body: Body | None = None
    tags: Tags | None = None

    @field_validator("title", "body", "tags", mode="before")
    @classmethod
    def reject_null(cls, value: Any) -> Any:
        if value is None:
            raise ValueError("Field may be omitted but must not be null")
        return value


class MoveRequest(CamelModel):
    """Новые соседи записки в полном списке; null — край доски."""

    prev_id: UUID | None
    next_id: UUID | None

    @model_validator(mode="after")
    def neighbours_differ(self) -> Self:
        if self.prev_id is not None and self.prev_id == self.next_id:
            raise ValueError("prevId and nextId must differ")
        return self


class Note(CamelModel):
    """Записка в ответах API."""

    id: UUID
    title: Title
    body: Body
    tags: Tags
    position: float
    created_at: AwareDatetime
    updated_at: AwareDatetime

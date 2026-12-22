from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

from app.schemas.notes import Note

CREATED_AT = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)
_positions = iter(range(1024, 10**9, 1024))


def make_note(**overrides: Any) -> Note:
    """Записка по контракту; позиции по умолчанию растут в порядке вызовов."""
    fields: dict[str, Any] = {
        "id": uuid4(),
        "title": "Записка",
        "body": "",
        "tags": [],
        "position": float(next(_positions)),
        "created_at": CREATED_AT,
        "updated_at": CREATED_AT,
    }
    fields.update(overrides)
    return Note(**fields)


class FakeClock:
    """Часы, которые двигаются только по команде."""

    def __init__(self) -> None:
        self.now = datetime(2026, 12, 22, 12, 0, tzinfo=UTC)

    def __call__(self) -> datetime:
        return self.now

    def advance(self, seconds: int = 60) -> datetime:
        self.now += timedelta(seconds=seconds)
        return self.now


def iso(value: datetime) -> str:
    return value.isoformat().replace("+00:00", "Z")

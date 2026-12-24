from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from app.schemas.notes import Note
from app.security import create_access_token

CREATED_AT = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)
# Пароль тестовых пользователей (фикстура add_user).
PASSWORD = "correct-horse-battery"
_positions = iter(range(1024, 10**9, 1024))


def make_note(**overrides: Any) -> Note:
    """Записка по контракту; позиции по умолчанию растут в порядке вызовов."""
    fields: dict[str, Any] = {
        "id": uuid4(),
        "title": "Записка",
        "body": "",
        "tags": [],
        "status": "todo",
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


def auth_headers(user_id: UUID) -> dict[str, str]:
    """Заголовок с действующим токеном пользователя — как после входа."""
    return {"Authorization": f"Bearer {create_access_token(user_id)}"}


def iso(value: datetime) -> str:
    return value.isoformat().replace("+00:00", "Z")

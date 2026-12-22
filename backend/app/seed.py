"""Начальные данные служебного пользователя demo.

Пользователя demo создаёт миграция d07aaeeb50d3 — без пароля, войти им нельзя.
Скрипт задаёт ему пароль из DEMO_PASSWORD (.env) и, если у demo нет записок,
кладёт ему записки из app/data/notes.json.

Запуск: python -m app.seed. Контейнер бэка делает это после миграций;
повторный запуск ничего не меняет, кроме пароля, если DEMO_PASSWORD сменился.
"""

import os
from pathlib import Path

from pydantic import TypeAdapter, ValidationError
from sqlalchemy.orm import Session

from app.db import get_session_factory
from app.repository import NotesRepository
from app.schemas.notes import Note
from app.schemas.users import Password
from app.security import hash_password, verify_password
from app.users import UsersRepository

SEED_PATH = Path(__file__).parent / "data" / "notes.json"
# Тот же адрес записан в миграции d07aaeeb50d3.
DEMO_EMAIL = "demo@example.com"


def load_seed_notes(path: Path = SEED_PATH) -> list[Note]:
    return TypeAdapter(list[Note]).validate_json(path.read_bytes())


def seed(session: Session, demo_password: str) -> int:
    """Пароль demo и его записки. Сколько записок добавлено: 20, если у demo
    их не было, иначе 0. Без commit."""
    demo = UsersRepository(session).get_by_email(DEMO_EMAIL)
    if demo is None:
        raise RuntimeError("No demo user: run alembic upgrade head first")
    if not verify_password(demo_password, demo.password_hash):
        demo.password_hash = hash_password(demo_password)

    repository = NotesRepository(session)
    # Та же блокировка, что у создания записки: два одновременных запуска
    # не засеют доску demo дважды.
    repository.lock_positions(demo.id)
    if not repository.is_empty(demo.id):
        return 0
    notes = load_seed_notes()
    repository.import_notes(demo.id, notes)
    return len(notes)


def demo_password_from_env() -> str:
    """DEMO_PASSWORD по тем же правилам, что пароль при регистрации."""
    try:
        return TypeAdapter(Password).validate_python(os.environ.get("DEMO_PASSWORD"))
    except ValidationError:
        raise SystemExit(
            "seed: DEMO_PASSWORD must be set to 8-128 characters (see .env.example)"
        ) from None


def main() -> None:
    demo_password = demo_password_from_env()
    with get_session_factory()() as session:
        added = seed(session, demo_password)
        session.commit()
    # Пароль в вывод не попадает.
    outcome = f"added {added} notes" if added else "notes exist, skipped"
    print(f"seed: demo password set, {outcome}")


if __name__ == "__main__":
    main()

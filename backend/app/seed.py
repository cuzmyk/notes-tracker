"""Начальные данные: записки из app/data/notes.json, только если таблица пуста.

Запуск: python -m app.seed. Контейнер бэка делает это после миграций;
повторный запуск ничего не меняет.
"""

from pathlib import Path

from pydantic import TypeAdapter
from sqlalchemy.orm import Session

from app.db import get_session_factory
from app.repository import NotesRepository
from app.schemas.notes import Note

SEED_PATH = Path(__file__).parent / "data" / "notes.json"


def load_seed_notes(path: Path = SEED_PATH) -> list[Note]:
    return TypeAdapter(list[Note]).validate_json(path.read_bytes())


def seed(session: Session) -> int:
    """Сколько записок добавлено: 20 на пустой базе, иначе 0. Без commit."""
    repository = NotesRepository(session)
    # Та же блокировка, что у создания записки: два одновременных запуска
    # не засеют базу дважды.
    repository.lock_positions()
    if not repository.is_empty():
        return 0
    notes = load_seed_notes()
    repository.import_notes(notes)
    return len(notes)


def main() -> None:
    with get_session_factory()() as session:
        added = seed(session)
        session.commit()
    print(f"seed: added {added} notes" if added else "seed: notes exist, skipped")


if __name__ == "__main__":
    main()

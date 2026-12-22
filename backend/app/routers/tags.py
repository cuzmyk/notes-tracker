from fastapi import APIRouter

from app.store import NoteStoreDep

router = APIRouter(prefix="/api/tags", tags=["tags"])


@router.get("", response_model=list[str])
def list_tags(store: NoteStoreDep) -> list[str]:
    """Все теги записок без повторов, по кодам символов (ё после я)."""
    return store.list_tags()

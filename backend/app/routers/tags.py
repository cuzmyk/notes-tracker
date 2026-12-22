from fastapi import APIRouter, Depends

from app.auth import CurrentUserDep, get_current_user
from app.schemas.errors import UNAUTHORIZED_RESPONSE
from app.store import NoteStoreDep

# Как и /api/notes — только для вошедших, проверка на уровне роутера.
router = APIRouter(
    prefix="/api/tags",
    tags=["tags"],
    dependencies=[Depends(get_current_user)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("", response_model=list[str])
def list_tags(store: NoteStoreDep, user: CurrentUserDep) -> list[str]:
    """Теги записок пользователя без повторов, по кодам символов (ё после я)."""
    return store.list_tags(user.id)

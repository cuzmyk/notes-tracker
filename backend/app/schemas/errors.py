from pydantic import BaseModel


class ErrorMessage(BaseModel):
    """Ошибка в формате FastAPI по умолчанию: {"detail": "..."}."""

    detail: str


NOT_FOUND_RESPONSE = {404: {"model": ErrorMessage, "description": "Note not found"}}

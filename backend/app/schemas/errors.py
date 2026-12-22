from typing import Any

from pydantic import BaseModel


class ErrorMessage(BaseModel):
    """Ошибка в формате FastAPI по умолчанию: {"detail": "..."}."""

    detail: str


def _error(description: str) -> dict[str, Any]:
    return {"model": ErrorMessage, "description": description}


NOT_FOUND_RESPONSE = {404: _error("Note not found")}
UNAUTHORIZED_RESPONSE = {401: _error("Not authenticated or token is invalid")}
EMAIL_TAKEN_RESPONSE = {409: _error("Email already registered")}
LOGIN_FAILED_RESPONSE = {401: _error("Incorrect email or password")}

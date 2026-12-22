from typing import Literal

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.routers import notes, tags
from app.store import InvalidMoveError, NoteNotFoundError


class HealthStatus(BaseModel):
    status: Literal["ok"]


app = FastAPI(title="Трекер записок")
app.include_router(notes.router)
app.include_router(tags.router)


@app.exception_handler(NoteNotFoundError)
def note_not_found(_request: Request, _exc: NoteNotFoundError) -> JSONResponse:
    return JSONResponse(
        {"detail": "Note not found"}, status_code=status.HTTP_404_NOT_FOUND
    )


@app.exception_handler(InvalidMoveError)
def invalid_move(_request: Request, exc: InvalidMoveError) -> JSONResponse:
    # Тот же формат, что у ошибок валидации FastAPI: список с путём к полю.
    error = {"type": "value_error", "loc": ["body", exc.field], "msg": exc.message}
    return JSONResponse(
        {"detail": [error]}, status_code=status.HTTP_422_UNPROCESSABLE_CONTENT
    )


@app.get("/api/health", response_model=HealthStatus)
def health() -> HealthStatus:
    return HealthStatus(status="ok")

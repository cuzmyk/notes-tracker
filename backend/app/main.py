import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeoutError

from app.repository import InvalidMoveError, NoteNotFoundError
from app.routers import auth, notes, tags
from app.security import jwt_secret
from app.users import EmailTakenError

logger = logging.getLogger(__name__)


class HealthStatus(BaseModel):
    status: Literal["ok"]


@asynccontextmanager
async def check_settings(_app: FastAPI) -> AsyncIterator[None]:
    # Без секрета токенов сервер не стартует, а не падает на первом входе.
    jwt_secret()
    yield


app = FastAPI(title="Трекер записок", lifespan=check_settings)
app.include_router(auth.router)
app.include_router(notes.router)
app.include_router(tags.router)


@app.exception_handler(NoteNotFoundError)
def note_not_found(_request: Request, _exc: NoteNotFoundError) -> JSONResponse:
    return JSONResponse(
        {"detail": "Note not found"}, status_code=status.HTTP_404_NOT_FOUND
    )


@app.exception_handler(EmailTakenError)
def email_taken(_request: Request, _exc: EmailTakenError) -> JSONResponse:
    return JSONResponse(
        {"detail": "Email already registered"}, status_code=status.HTTP_409_CONFLICT
    )


@app.exception_handler(RequestValidationError)
def invalid_request(_request: Request, exc: RequestValidationError) -> JSONResponse:
    # Формат FastAPI, но только loc, msg и type (docs/contract.md): input и ctx
    # возвращали бы введённое — при регистрации это пароль.
    errors = [
        {"type": error["type"], "loc": error["loc"], "msg": error["msg"]}
        for error in exc.errors()
    ]
    return JSONResponse(
        {"detail": jsonable_encoder(errors)},
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
    )


@app.exception_handler(InvalidMoveError)
def invalid_move(_request: Request, exc: InvalidMoveError) -> JSONResponse:
    # Тот же формат, что у ошибок валидации FastAPI: список с путём к полю.
    error = {"type": "value_error", "loc": ["body", exc.field], "msg": exc.message}
    return JSONResponse(
        {"detail": [error]}, status_code=status.HTTP_422_UNPROCESSABLE_CONTENT
    )


@app.exception_handler(OperationalError)
@app.exception_handler(PoolTimeoutError)
def database_unavailable(_request: Request, exc: Exception) -> JSONResponse:
    # Подробности — только в лог сервера: строка подключения, хост и стектрейс
    # в ответ не попадают.
    logger.warning("Database unavailable: %s", exc)
    return JSONResponse(
        {"detail": "Database unavailable"},
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
    )


@app.get("/api/health", response_model=HealthStatus)
def health() -> HealthStatus:
    return HealthStatus(status="ok")

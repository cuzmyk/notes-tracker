"""Подключение к PostgreSQL: движок, сессия на запрос, базовый класс моделей.

Строка подключения — из переменной окружения DATABASE_URL (образец — .env.example
в корне репозитория). Таблицы создаются только миграциями (migrations/).
"""

import os
from collections.abc import Iterator
from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy import Engine, MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

# Имена ограничений и индексов задаются явно: модели и миграции называют их
# одинаково, и downgrade удаляет ровно то, что создал upgrade.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def database_url() -> str:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return url


def make_engine(url: str) -> Engine:
    # connect_timeout — при недоступной базе запрос быстро получает 503, а не висит;
    # pool_pre_ping — после перезапуска базы мёртвые соединения пула заменяются;
    # hide_parameters — текст ошибки идёт в лог, а параметры запроса бывают
    # секретами (хэш пароля в INSERT пользователя).
    return create_engine(
        url,
        pool_pre_ping=True,
        hide_parameters=True,
        connect_args={"connect_timeout": 3},
    )


@lru_cache
def get_session_factory() -> sessionmaker[Session]:
    """Один пул соединений на процесс; сессии — по одной на запрос."""
    return sessionmaker(make_engine(database_url()), expire_on_commit=False)


SessionFactoryDep = Annotated[sessionmaker[Session], Depends(get_session_factory)]


def get_session(factory: SessionFactoryDep) -> Iterator[Session]:
    """Сессия на запрос: commit при успехе, rollback при любой ошибке."""
    with factory() as session:
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise


# scope="function": commit выполняется до отправки ответа. Без этого FastAPI
# закрывает зависимость после ответа, и клиент получил бы 201 при упавшем commit.
SessionDep = Annotated[Session, Depends(get_session, scope="function")]

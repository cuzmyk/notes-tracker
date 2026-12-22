FROM python:3.12-slim

# uv той же версии, что у разработчиков; без установки через pip.
COPY --from=ghcr.io/astral-sh/uv:0.13.9 /uv /bin/uv

ENV PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never

WORKDIR /app

# Сначала только файлы зависимостей: правка кода не переустанавливает их.
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --frozen --no-dev --no-install-project

COPY alembic.ini ./
COPY migrations ./migrations
COPY app ./app

RUN useradd --create-home --uid 10001 appuser
USER appuser

ENV PATH="/app/.venv/bin:$PATH"
EXPOSE 8000

# Проверка живости без curl: Python в образе уже есть.
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health', timeout=2)"]

# Старт: миграции до head, начальные данные (только в пустую базу), сервер.
# exec — сервер становится главным процессом и получает сигнал остановки.
CMD ["sh", "-c", "alembic upgrade head && python -m app.seed && exec fastapi run app/main.py --host 0.0.0.0 --port 8000"]

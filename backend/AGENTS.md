# Бэкенд

## Команды (из backend/)

- uv run fastapi dev app/main.py — сервер на http://localhost:8000, Swagger UI на /docs
- uv run ruff check . · uv run ruff format --check . · uv run pytest
- Любая команда Python — через uv run, окружение вручную не активируется.
- Docker: docker build -t notes-tracker-backend:dev . · docker run -d --name notes-api -p 8000:8000 notes-tracker-backend:dev; статус healthcheck — docker ps

## Структура

- app/main.py — создание приложения, подключение роутеров и GET /api/health
- Новые эндпоинты — в app/routers/<ресурс>.py, схемы — в app/schemas/; базовая схема с алиасами — app/schemas/base.py
- tests/ — тесты pytest, файл на роутер; запросы через fastapi.testclient.TestClient

## Соглашения

- Python 3.12 (.python-version); настройки pytest и ruff — в pyproject.toml.
- Все пути API начинаются с /api.
- JSON в camelCase через алиасы Pydantic (docs/adr/0001).
- У каждого эндпоинта явно задана схема ответа (response_model).
- Хранилище — только через зависимость (NoteStoreDep = Depends(get_note_store)); эндпоинты не импортируют хранилище напрямую, тесты подменяют его через app.dependency_overrides (фикстура client).
- Коды ответов — строго по таблице эндпоинтов в docs/contract.md: ошибка — это код (404, 422), а не 200 с полем error. «Не найдено» и неверное перемещение — исключения хранилища, в коды их переводят обработчики в app/main.py.
- CORS не включать: фронт ходит через прокси Vite на тот же адрес. Разрешение для всех источников запрещено.
- После изменения схем или эндпоинтов — uv run python scripts/export_openapi.py и коммит docs/openapi.json.
- Линтер ruff с правилами E, F, I, N, UP, B, SIM (N — имена в snake_case); форматирование — ruff format.

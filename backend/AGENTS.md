# Бэкенд

## Команды

- Всё вместе (из корня): docker compose up -d --build — база и бэк на :8000; при старте бэк применяет миграции, задаёт пароль demo и засевает его доску, если она пуста. Бэку нужны JWT_SECRET и DEMO_PASSWORD в .env (образец — .env.example), без них он не стартует. Остановить: docker compose down (данные в томе остаются); с нуля: docker compose down -v.
- Только база (из корня): docker compose up -d db — нужна для тестов, миграций и fastapi dev.
- Из backend/, переменные — из ../.env через --env-file (сам .env не читать):
  - uv run --env-file ../.env pytest — тесты на базе notes_test
  - uv run --env-file ../.env alembic upgrade head · alembic downgrade -1 · alembic upgrade head --sql
  - uv run --env-file ../.env fastapi dev app/main.py — сервер с перезагрузкой на :8000 (контейнер бэка перед этим остановить); Swagger UI — /docs, вход кнопкой Authorize
  - uv run ruff check . · uv run ruff format --check .
- Любая команда Python — через uv run, окружение вручную не активируется.

## Структура

- app/main.py — создание приложения, роутеры, обработчики ошибок (404, 409, 422, 503), проверка JWT_SECRET при старте и GET /api/health
- app/routers/<ресурс>.py — эндпоинты (auth.py — регистрация, вход, /api/me); app/schemas/ — схемы, базовая с алиасами — base.py
- app/db.py — движок, сессия на запрос (SessionDep), Base моделей; app/models.py — таблицы (docs/adr/0003, users и notes.owner_id)
- app/repository.py — NotesRepository и исключения хранилища; app/users.py — UsersRepository; app/store.py — зависимости NoteStoreDep и UsersDep
- app/security.py — хэши паролей (pwdlib, Argon2) и JWT (PyJWT, HS256); app/auth.py — вход и зависимость get_current_user (CurrentUserDep)
- app/seed.py — пароль demo из DEMO_PASSWORD и его записки из app/data/notes.json, если у demo их нет
- migrations/ — Alembic; alembic.ini — только ASCII (на Windows Alembic читает его в кодировке системы)
- tests/ — pytest; conftest.py — тестовая база, откат транзакции после теста, фикстуры client и db

## Соглашения

- Python 3.12 (.python-version); настройки pytest и ruff — в pyproject.toml.
- Все пути API начинаются с /api.
- JSON в camelCase через алиасы Pydantic (docs/adr/0001).
- У каждого эндпоинта явно задана схема ответа (response_model).
- Хранилище — только через зависимость NoteStoreDep; эндпоинты не знают, что под ней база. Смена хранения не трогает роутеры, схемы и docs/openapi.json.
- Сессия — одна на запрос (SessionDep, scope="function": commit до отправки ответа, rollback при любой ошибке). Глобальной сессии нет; репозиторий сам не делает commit.
- Запросы — через ORM или с параметрами; SQL из f-строк и конкатенации не собирать.
- Теги списка записок — жадно (selectinload) одним дополнительным запросом; связи помечены lazy="raise", поэтому ленивая загрузка падает сразу, а не превращается в N+1.
- Позиции меняются под advisory-блокировкой (NotesRepository.lock_positions) — создание, перемещение, засев.
- Статус записки — колонка доски (docs/adr/0005). Список статусов один — NoteStatus в app/schemas/notes.py; ограничение ck_notes_status_known в миграции повторяет его, совпадение держит tests/test_migrations.py. Новый статус — новая миграция, пересоздающая ограничение, и правка frontend/src/features/statuses.ts.
- Позиции сравниваются только внутри колонки: новая записка — первая в своей колонке, соседи при перемещении — из целевой колонки (иначе 422), перенумеровывается только целевая колонка. Статус меняет только move; PATCH его не применяет, updatedAt он не трогает.
- Коды ответов — строго по таблице эндпоинтов в docs/contract.md: ошибка — это код (404, 422), а не 200 с полем error. «Не найдено» и неверное перемещение — исключения хранилища, в коды их переводят обработчики в app/main.py. Недоступная база — 503 {"detail": "Database unavailable"}, подробности только в лог.
- CORS не включать: фронт ходит через прокси Vite на тот же адрес. Разрешение для всех источников запрещено.
- После изменения схем или эндпоинтов — uv run python scripts/export_openapi.py и коммит docs/openapi.json.
- Линтер ruff с правилами E, F, I, N, UP, B, SIM (N — имена в snake_case); форматирование — ruff format.

## Доступ и безопасность

- Записки и теги — только для вошедших: get_current_user подключён в dependencies роутеров notes и tags. Новый роутер с данными пользователя — так же. tests/test_isolation.py обходит все операции из схемы API и ждёт 401 без токена у всех, кроме PUBLIC_ROUTES.
- Каждый метод NotesRepository принимает owner_id первым обязательным аргументом, и каждый запрос к notes фильтрует по нему (начало запроса — _owned). Эндпоинт передаёт user.id из CurrentUserDep.
- Чужая записка — 404, как несуществующая, не 403. Соседи при перемещении — тоже только свои.
- Новая операция с записками — тест изоляции в tests/test_isolation.py: пользователь Б получает 404 или пустой список, данные А не меняются.
- Пароли — только pwdlib (PasswordHash.recommended(), Argon2id); hashlib рядом с паролями не использовать. Пароль и хэш не попадают в ответы, логи и токен.
- Ответ 422 — только loc, msg и type (обработчик RequestValidationError в app/main.py): стандартный input FastAPI вернул бы пароль. Движок — с hide_parameters=True: текст ошибки базы идёт в лог без параметров запроса. Оба правила держат тесты test_422_does_not_echo_password и test_database_errors_do_not_carry_query_parameters.
- Секрет токенов — только из JWT_SECRET, без значения по умолчанию в коде; алгоритм при проверке задан явно (HS256); в нагрузке только sub, iat, exp.
- Ошибки входа — одно сообщение для неверного email и пароля; 401 по токену — без причины.

## База и миграции

- Таблицы создаются только миграциями: create_all в коде приложения и тестов запрещён.
- Новая миграция — по навыку .claude/skills/new-migration. Миграции, слитые в main, не редактируются — только новая.
- Чек-лист ревью миграции:
  - длины строк и обязательность полей совпадают с docs/contract.md;
  - уникальность имени тега, составной ключ у связей;
  - каскадное удаление связей при удалении записки;
  - индекс на notes.position;
  - downgrade удаляет ровно то, что создал upgrade.
- Тесты — только на базе с суффиксом _test (TEST_DATABASE_URL); фикстура пересоздаёт её и накатывает миграции, каждый тест откатывается. Рабочую базу тесты не трогают.
- tests/test_migrations.py проверяет, что схема после миграций совпадает с моделями и что downgrade до base и обратно проходит.
- NOT NULL-столбец в таблицу с данными — три шага в одной миграции: столбец без NOT NULL → заполнение → NOT NULL и ограничения. Автогенерация делает столбец обязательным сразу; такую миграцию проверять на базе с данными (tests/test_migrations.py).
- Агент смотрит базу только ролью agent_readonly (SELECT и default privileges на будущие таблицы; создание — scripts/agent_readonly.sql). Таблицу users (хэши паролей) роль не читает: миграция, создающая таблицу с секретами, сразу делает REVOKE от agent_readonly, а scripts/agent_readonly.sql повторяет его. Подключение MCP со строкой этой роли — в личных настройках, не в репозитории. Пароль владельца базы агенту не нужен.

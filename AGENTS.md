# Трекер записок

Учебный монорепозиторий: доска личных записок с тегами.
Спецификация — docs/spec.md, контракт данных — docs/contract.md, решения — docs/adr/.

## Стек

- frontend/: React 19.3, TypeScript 6.0, Vite 8.4, TanStack Query 5, openapi-typescript 7, Vitest 5.1, Testing Library, ESLint 10; Node 24 LTS, npm
- backend/: Python 3.12, FastAPI 0.168, Pydantic 2.14, SQLAlchemy 2.1 (синхронная) + psycopg 3, Alembic 1.20, pwdlib 0.4 (Argon2), PyJWT 2.15, pytest 9.2, ruff 0.17; зависимости через uv 0.13; образ — backend/Dockerfile
- База: PostgreSQL 17 в docker-compose.yml (корень) вместе с бэком; секреты — в .env, образец — .env.example
- Точные версии — в frontend/package-lock.json и backend/uv.lock. Не обновляй мажорные версии.

## Структура

- docs/ — spec.md, contract.md (с таблицей эндпоинтов), openapi.json (выгружается из бэка), adr/NNNN-краткое-имя.md
- docker-compose.yml, .env.example — запуск базы и бэка
- frontend/ — веб-интерфейс, правила в frontend/AGENTS.md
- backend/ — API, правила в backend/AGENTS.md
- .claude/skills/ — навыки проекта; .claude/settings.json — разрешения агента

## Рабочий цикл

- Перед кодом — план; жди подтверждения.
- Один шаг — одно изменение, после шага запускай навык verify.
- После зелёного шага — коммит в ветке урока (m09, m10…).
- Ветка урока вливается в main только после приёмки урока, с тегом mNN-done.
- Контракт меняется только вместе с обеими сторонами и тестом.
- Изменение API — через навык new-endpoint; контракт, docs/openapi.json и типы фронта (schema.d.ts) меняются вместе.
- Изменение способа хранения не меняет контракт; diff docs/openapi.json — повод остановиться.
- Изменение схемы базы — через навык new-migration.
- Контракт и функции — только из docs/spec.md; раздел «Не входит в проект» — запрет.
- Неочевидное решение — черновик записи в docs/adr/ по навыку .claude/skills/adr/SKILL.md (если навык не подхватился — прочитай файл и выполни шаги), решение за человеком.

## Запреты

- Не читай и не меняй .env. Для примеров — .env.example.
- Не добавляй зависимости без вопроса.
- Не делай git push.
- Не создавай файлы вне frontend/, backend/, docs/ без вопроса.

-- Роль агента только на чтение (урок 13, шаг 5.8). Роль живёт в томе базы:
-- после docker compose down -v её нужно создать заново.
--
-- Выполнять от владельца базы — того же пользователя, от которого идут миграции,
-- иначе правило для будущих таблиц не сработает. Из корня репозитория:
--   docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backend/scripts/agent_readonly.sql
-- Пароль задаётся отдельно и в репозиторий не попадает:
--   docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\password agent_readonly"'

CREATE ROLE agent_readonly LOGIN;
GRANT CONNECT ON DATABASE notes TO agent_readonly;
GRANT USAGE ON SCHEMA public TO agent_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO agent_readonly;
-- таблицы из будущих миграций тоже будут доступны на чтение
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO agent_readonly;
-- кроме хэшей паролей (урок 14). Миграция d07aaeeb50d3 отзывает это право сама,
-- если роль уже есть; здесь — на случай, когда роль создают после миграций.
REVOKE ALL ON TABLE users FROM agent_readonly;

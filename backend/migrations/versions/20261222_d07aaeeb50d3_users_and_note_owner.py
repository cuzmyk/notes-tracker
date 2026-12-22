"""users and note owner

Пользователи и владелец записки (урок 14). У записок, которые уже лежат в базе,
владельца нет, поэтому notes.owner_id добавляется в три шага: столбец без
ограничения → служебный пользователь demo получает все записки → NOT NULL,
внешний ключ и индекс. Автогенерация делает столбец обязательным сразу,
и на базе с записками такая миграция падает.

Revision ID: d07aaeeb50d3
Revises: 4d4185bf6dda
Create Date: 2026-12-22 16:11:27.807314

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d07aaeeb50d3"
down_revision: str | Sequence[str] | None = "4d4185bf6dda"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Служебный пользователь; то же значение — app.seed.DEMO_EMAIL. Миграция
# не импортирует код приложения: он меняется, а миграция — нет.
DEMO_EMAIL = "demo@example.com"

# Роль агента читает новые таблицы по default privileges
# (backend/scripts/agent_readonly.sql). Хэши паролей ей не нужны.
# Роли может не быть (чистая база, CI) — тогда отзывать нечего.
REVOKE_USERS_FROM_AGENT = """
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'agent_readonly') THEN
        REVOKE ALL ON TABLE users FROM agent_readonly;
    END IF;
END
$$
"""


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "email = lower(email)", name=op.f("ck_users_email_lowercase")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
        sa.UniqueConstraint("email", name=op.f("uq_users_email")),
    )
    op.execute(REVOKE_USERS_FROM_AGENT)

    # Шаг 1. Столбец без NOT NULL: у существующих записок значения ещё нет.
    op.add_column("notes", sa.Column("owner_id", sa.Uuid(), nullable=True))

    # Шаг 2. Служебный demo без пароля (войти нельзя; пароль задаёт app/seed.py
    # из DEMO_PASSWORD) получает все записки, что уже есть.
    op.execute(
        sa.text(
            "INSERT INTO users (id, email, password_hash, created_at) "
            "VALUES (gen_random_uuid(), :email, NULL, now())"
        ).bindparams(email=DEMO_EMAIL)
    )
    op.execute(
        sa.text(
            "UPDATE notes SET owner_id = (SELECT id FROM users WHERE email = :email)"
        ).bindparams(email=DEMO_EMAIL)
    )

    # Шаг 3. Теперь у каждой записки есть владелец: ограничения можно ставить.
    op.alter_column("notes", "owner_id", nullable=False)
    op.create_foreign_key(
        op.f("fk_notes_owner_id_users"),
        "notes",
        "users",
        ["owner_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index(op.f("ix_notes_owner_id"), "notes", ["owner_id"], unique=False)


def downgrade() -> None:
    # Записки остаются, но теряют владельца: доски всех пользователей
    # снова сливаются в одну, как в уроке 13. Пользователи удаляются.
    op.drop_index(op.f("ix_notes_owner_id"), table_name="notes")
    op.drop_constraint(op.f("fk_notes_owner_id_users"), "notes", type_="foreignkey")
    op.drop_column("notes", "owner_id")
    op.drop_table("users")

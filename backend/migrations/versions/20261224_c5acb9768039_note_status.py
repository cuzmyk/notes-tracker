"""note status

Статус записки — колонка доски (docs/adr/0005). Столбец добавляется сразу
обязательным: значение по умолчанию 'todo' заполняет записки, которые уже лежат
в базе, поэтому трёх шагов, как у owner_id, не нужно. Ограничение CHECK
автогенерация не видит — оно дописано вручную.

Revision ID: c5acb9768039
Revises: d07aaeeb50d3
Create Date: 2026-12-24 11:28:17.012664

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c5acb9768039"
down_revision: str | Sequence[str] | None = "d07aaeeb50d3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Тот же список — app.schemas.notes.NoteStatus. Миграция не импортирует код
# приложения: он меняется, а миграция — нет. Совпадение держит
# tests/test_migrations.py.
STATUSES = ("todo", "in_progress", "review", "done")


def upgrade() -> None:
    op.add_column(
        "notes",
        sa.Column(
            "status", sa.String(length=16), server_default="todo", nullable=False
        ),
    )
    known = ", ".join(f"'{status}'" for status in STATUSES)
    op.create_check_constraint(
        op.f("ck_notes_status_known"), "notes", f"status IN ({known})"
    )


def downgrade() -> None:
    # Записки остаются, статус теряется: доска снова без колонок.
    op.drop_constraint(op.f("ck_notes_status_known"), "notes", type_="check")
    op.drop_column("notes", "status")

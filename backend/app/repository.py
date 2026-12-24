"""Записки в PostgreSQL. У каждой записки есть владелец (урок 14).

Каждый метод принимает owner_id первым обязательным аргументом, и каждый запрос
к notes фильтрует по нему: чужая записка для репозитория не существует, и в API
это 404, как у несуществующей. Позиции считаются среди записок владельца в одной
колонке — с тем же статусом (docs/adr/0005).

Репозиторий работает в сессии запроса и сам не делает commit: commit или rollback
делает зависимость get_session (app/db.py), поэтому запрос сохраняется целиком
или никак. Таблицы — app/models.py, решение о тегах — docs/adr/0003.
"""

from collections.abc import Callable, Collection, Iterable
from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import Select, delete, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session, selectinload

from app.models import NoteRow, NoteTagRow, TagRow
from app.positions import POSITION_STEP, position_between, renumbered_positions
from app.schemas.notes import Note, NoteCreate, NoteStatus, NoteUpdate

# Первый ключ advisory-блокировки порядка карточек (b"note"); второй — хэш id
# владельца. Создание, перемещение и засев у одного пользователя идут по одному,
# чтобы две записки не получили одну позицию; разные пользователи друг друга
# не ждут (разве что при совпадении хэшей — это лишь пауза, не ошибка).
POSITIONS_LOCK_CLASS = 0x6E6F7465

Clock = Callable[[], datetime]


class NoteNotFoundError(Exception):
    """Нет записки или соседа, названного при перемещении, среди записок владельца."""


class InvalidMoveError(Exception):
    """Соседи при перемещении заданы противоречиво; field — поле запроса в camelCase."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field
        self.message = message


def utc_now() -> datetime:
    """Текущее время в UTC с точностью до секунды — как даты в начальных данных."""
    return datetime.now(UTC).replace(microsecond=0)


class NotesRepository:
    def __init__(self, session: Session, clock: Clock = utc_now) -> None:
        self._session = session
        self._clock = clock

    def list_notes(self, owner_id: UUID, tags: Collection[str] = ()) -> list[Note]:
        """Записки по position; с тегами — «любой из выбранных». Два запроса."""
        query = _with_tags(_owned(owner_id)).order_by(*_BOARD_ORDER)
        if tags:
            with_selected = (
                select(NoteTagRow.note_id)
                .join(TagRow, NoteTagRow.tag_id == TagRow.id)
                .where(TagRow.name.in_(tags))
            )
            query = query.where(NoteRow.id.in_(with_selected))
        return [_to_note(row) for row in self._session.scalars(query)]

    def get(self, owner_id: UUID, note_id: str) -> Note:
        return _to_note(self._get(owner_id, note_id))

    def list_tags(self, owner_id: UUID) -> list[str]:
        """Теги записок владельца без повторов, по кодам символов.

        Сортировка в Python: сопоставление базы ставит «ё» рядом с «е»,
        а контракт — после «я» (docs/adr/0003).
        """
        names = self._session.scalars(
            select(TagRow.name)
            .join(NoteTagRow, NoteTagRow.tag_id == TagRow.id)
            .join(NoteRow, NoteRow.id == NoteTagRow.note_id)
            .where(NoteRow.owner_id == owner_id)
            .distinct()
        )
        return sorted(names)

    def create(self, owner_id: UUID, data: NoteCreate) -> Note:
        """Новая записка встаёт первой в своей колонке."""
        self.lock_positions(owner_id)
        first = self._session.scalar(
            select(func.min(NoteRow.position)).where(
                NoteRow.owner_id == owner_id, NoteRow.status == data.status
            )
        )
        position = position_between(None, first)
        now = self._clock()
        row = NoteRow(
            id=uuid4(),
            owner_id=owner_id,
            title=data.title,
            body=data.body,
            status=data.status,
            position=POSITION_STEP if position is None else position,
            created_at=now,
            updated_at=now,
        )
        row.tag_links = self._links(data.tags)
        self._session.add(row)
        self._session.flush()
        return _to_note(row)

    def update(self, owner_id: UUID, note_id: str, patch: NoteUpdate) -> Note:
        """Меняет присланные поля; updatedAt — только при настоящем изменении."""
        # FOR UPDATE: две правки одной записки идут по очереди и не сталкиваются
        # на связях с тегами.
        row = self._get(owner_id, note_id, for_update=True)
        current = _to_note(row)
        changes = patch.model_dump(exclude_unset=True, by_alias=False)
        changed = {
            field: value
            for field, value in changes.items()
            if getattr(current, field) != value
        }
        if not changed:
            return current
        if "title" in changed:
            row.title = changed["title"]
        if "body" in changed:
            row.body = changed["body"]
        if "tags" in changed:
            # Сначала удалить старые связи: иначе вставка той же пары
            # (note_id, tag_id) с новым номером столкнётся с первичным ключом.
            row.tag_links.clear()
            self._session.flush()
            row.tag_links = self._links(changed["tags"])
        row.updated_at = self._clock()
        self._session.flush()
        return _to_note(row)

    def delete(self, owner_id: UUID, note_id: str) -> None:
        """Связи с тегами удаляет база (ON DELETE CASCADE)."""
        result = self._session.execute(
            delete(NoteRow).where(
                NoteRow.id == _parse_id(note_id), NoteRow.owner_id == owner_id
            )
        )
        if result.rowcount == 0:
            raise NoteNotFoundError

    def move(
        self,
        owner_id: UUID,
        note_id: str,
        prev_id: UUID | None,
        next_id: UUID | None,
        status: NoteStatus | None = None,
    ) -> Note:
        """Ставит записку в колонку status между соседями из неё.

        Без status колонка прежняя. updatedAt не меняется (docs/contract.md,
        docs/adr/0005). Соседи — только из записок владельца: чужой id — 404,
        как неизвестный; сосед из другой колонки — 422.
        """
        self.lock_positions(owner_id)
        moving = self._get(owner_id, note_id)
        target = status or moving.status
        if moving.id in (prev_id, next_id):
            field = "prevId" if prev_id == moving.id else "nextId"
            raise InvalidMoveError(field, "A note cannot be its own neighbour")
        prev = self._neighbour(owner_id, prev_id)
        next_ = self._neighbour(owner_id, next_id)
        self._check_neighbours(owner_id, moving, target, prev, next_)

        moving.status = target
        position = position_between(
            prev.position if prev else None, next_.position if next_ else None
        )
        if position is not None:
            moving.position = position
        else:
            # Зазор исчерпан: перенумеровать колонку владельца в новом порядке.
            others = list(
                self._session.scalars(
                    _owned(owner_id)
                    .where(NoteRow.status == target, NoteRow.id != moving.id)
                    .order_by(*_BOARD_ORDER)
                )
            )
            insert_at = others.index(prev) + 1 if prev else 0
            ordered = [*others[:insert_at], moving, *others[insert_at:]]
            for row, new_position in zip(
                ordered, renumbered_positions(len(ordered)), strict=True
            ):
                row.position = new_position
        self._session.flush()
        return _to_note(moving)

    def import_notes(self, owner_id: UUID, notes: Iterable[Note]) -> None:
        """Записки как есть, с их id, позициями и датами: начальные данные, тесты."""
        for note in notes:
            row = NoteRow(
                id=note.id,
                owner_id=owner_id,
                title=note.title,
                body=note.body,
                status=note.status,
                position=note.position,
                created_at=note.created_at,
                updated_at=note.updated_at,
            )
            row.tag_links = self._links(note.tags)
            self._session.add(row)
        self._session.flush()

    def is_empty(self, owner_id: UUID) -> bool:
        query = select(NoteRow.id).where(NoteRow.owner_id == owner_id).limit(1)
        return self._session.scalar(query) is None

    def lock_positions(self, owner_id: UUID) -> None:
        # Блокировка снимается сама в конце транзакции (commit или rollback).
        self._session.execute(
            select(
                func.pg_advisory_xact_lock(
                    POSITIONS_LOCK_CLASS, func.hashtext(str(owner_id))
                )
            )
        )

    def _links(self, names: list[str]) -> list[NoteTagRow]:
        tags = self._tags_by_name(names)
        return [
            NoteTagRow(tag=tags[name], position=index)
            for index, name in enumerate(names)
        ]

    def _tags_by_name(self, names: list[str]) -> dict[str, TagRow]:
        """Строки tags для имён; недостающие создаются.

        Таблица tags общая: строка — только имя. Чей тег, решают связи
        с записками, поэтому список тегов идёт через записки владельца.
        ON CONFLICT DO NOTHING: параллельный запрос с тем же новым тегом
        не падает на уникальности имени.
        """
        if not names:
            return {}
        self._session.execute(
            pg_insert(TagRow)
            .values([{"id": uuid4(), "name": name} for name in names])
            .on_conflict_do_nothing(index_elements=[TagRow.name])
        )
        rows = self._session.scalars(select(TagRow).where(TagRow.name.in_(names)))
        return {row.name: row for row in rows}

    def _check_neighbours(
        self,
        owner_id: UUID,
        moving: NoteRow,
        target: str,
        prev: NoteRow | None,
        next_: NoteRow | None,
    ) -> None:
        for field, neighbour in (("prevId", prev), ("nextId", next_)):
            if neighbour is not None and neighbour.status != target:
                raise InvalidMoveError(field, "Neighbour must be in the target column")
        if (
            prev is None
            and next_ is None
            and self._count_others(owner_id, target, moving.id) > 0
        ):
            # Оба края сразу — это пустая колонка; при других записках место не задано.
            raise InvalidMoveError(
                "nextId", "At least one neighbour is required in a non-empty column"
            )
        if prev is not None and next_ is not None and prev.position >= next_.position:
            raise InvalidMoveError(
                "nextId", "nextId must come after prevId in the column"
            )

    def _count_others(self, owner_id: UUID, status: str, note_id: UUID) -> int:
        """Сколько других записок владельца в колонке status."""
        query = (
            select(func.count())
            .select_from(NoteRow)
            .where(
                NoteRow.owner_id == owner_id,
                NoteRow.status == status,
                NoteRow.id != note_id,
            )
        )
        return self._session.scalar(query) or 0

    def _get(
        self, owner_id: UUID, note_id: str, *, for_update: bool = False
    ) -> NoteRow:
        query = _with_tags(_owned(owner_id)).where(NoteRow.id == _parse_id(note_id))
        row = self._session.scalar(query.with_for_update() if for_update else query)
        if row is None:
            raise NoteNotFoundError
        return row

    def _neighbour(self, owner_id: UUID, note_id: UUID | None) -> NoteRow | None:
        if note_id is None:
            return None
        row = self._session.scalar(_owned(owner_id).where(NoteRow.id == note_id))
        if row is None:
            raise NoteNotFoundError
        return row


# id — последний ключ, чтобы порядок был однозначным при равных позициях.
_BOARD_ORDER = (NoteRow.position, NoteRow.created_at, NoteRow.id)


def _owned(owner_id: UUID) -> Select[tuple[NoteRow]]:
    """Начало любого запроса записок: только записки владельца."""
    return select(NoteRow).where(NoteRow.owner_id == owner_id)


def _with_tags(query: Select[tuple[NoteRow]]) -> Select[tuple[NoteRow]]:
    """Теги всех записок — одним дополнительным запросом (без N+1)."""
    return query.options(
        selectinload(NoteRow.tag_links).joinedload(NoteTagRow.tag, innerjoin=True)
    )


def _parse_id(note_id: str) -> UUID:
    """id из пути: не похожий на UUID — то же, что неизвестный (404)."""
    try:
        return UUID(note_id)
    except ValueError:
        raise NoteNotFoundError from None


def _to_note(row: NoteRow) -> Note:
    return Note(
        id=row.id,
        title=row.title,
        body=row.body,
        tags=[link.tag.name for link in row.tag_links],
        status=row.status,
        position=row.position,
        created_at=row.created_at.astimezone(UTC),
        updated_at=row.updated_at.astimezone(UTC),
    )

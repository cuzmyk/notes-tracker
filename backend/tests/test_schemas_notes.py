from datetime import UTC, datetime
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.schemas.notes import MoveRequest, Note, NoteCreate, NoteUpdate


def error_locs(
    exc: pytest.ExceptionInfo[ValidationError],
) -> list[tuple[str | int, ...]]:
    return [error["loc"] for error in exc.value.errors()]


class TestNoteCreateTitle:
    def test_trims_spaces(self) -> None:
        assert NoteCreate(title="  Созвон  ").title == "Созвон"

    @pytest.mark.parametrize("title", ["", "   "])
    def test_empty_title_is_rejected(self, title: str) -> None:
        with pytest.raises(ValidationError) as exc:
            NoteCreate(title=title)
        assert error_locs(exc) == [("title",)]

    def test_missing_title_is_rejected(self) -> None:
        with pytest.raises(ValidationError) as exc:
            NoteCreate.model_validate({"body": "текст"})
        assert error_locs(exc) == [("title",)]

    def test_120_characters_allowed_121_rejected(self) -> None:
        assert len(NoteCreate(title="я" * 120).title) == 120
        with pytest.raises(ValidationError) as exc:
            NoteCreate(title="я" * 121)
        assert error_locs(exc) == [("title",)]

    def test_length_is_counted_in_characters_not_bytes(self) -> None:
        assert NoteCreate(title="😀" * 120).title == "😀" * 120

    def test_spaces_around_do_not_count(self) -> None:
        assert NoteCreate(title=" " + "я" * 120 + " ").title == "я" * 120


class TestNoteCreateBody:
    def test_defaults_to_empty(self) -> None:
        assert NoteCreate(title="Т").body == ""

    def test_kept_as_is(self) -> None:
        body = "  первая строка\n\nвторая  "
        assert NoteCreate(title="Т", body=body).body == body

    def test_5000_characters_allowed_5001_rejected(self) -> None:
        assert len(NoteCreate(title="Т", body="я" * 5000).body) == 5000
        with pytest.raises(ValidationError) as exc:
            NoteCreate(title="Т", body="я" * 5001)
        assert error_locs(exc) == [("body",)]


class TestTags:
    def test_default_to_empty(self) -> None:
        assert NoteCreate(title="Т").tags == []

    def test_trimmed_lowercased_deduplicated_in_first_occurrence_order(self) -> None:
        note = NoteCreate(title="Т", tags=[" Работа ", "дом", "РАБОТА", "Срочно"])
        assert note.tags == ["работа", "дом", "срочно"]

    def test_10_tags_allowed_11_rejected(self) -> None:
        assert (
            len(NoteCreate(title="Т", tags=[f"тег{i}" for i in range(10)]).tags) == 10
        )
        with pytest.raises(ValidationError) as exc:
            NoteCreate(title="Т", tags=[f"тег{i}" for i in range(11)])
        assert error_locs(exc) == [("tags",)]

    def test_limit_is_checked_after_removing_duplicates(self) -> None:
        tags = [f"тег{i}" for i in range(10)] + ["ТЕГ0"]
        assert len(NoteCreate(title="Т", tags=tags).tags) == 10

    def test_tag_of_30_characters_allowed_31_rejected(self) -> None:
        assert NoteCreate(title="Т", tags=["я" * 30]).tags == ["я" * 30]
        with pytest.raises(ValidationError) as exc:
            NoteCreate(title="Т", tags=["дом", "я" * 31])
        assert error_locs(exc) == [("tags", 1)]

    def test_tag_length_is_counted_after_trimming(self) -> None:
        assert NoteCreate(title="Т", tags=[" " + "я" * 30 + " "]).tags == ["я" * 30]

    def test_blank_tag_is_rejected(self) -> None:
        with pytest.raises(ValidationError) as exc:
            NoteCreate(title="Т", tags=["   "])
        assert error_locs(exc) == [("tags", 0)]

    def test_non_string_tag_is_rejected(self) -> None:
        with pytest.raises(ValidationError):
            NoteCreate.model_validate({"title": "Т", "tags": [42]})


class TestCamelCase:
    def test_server_fields_sent_by_client_are_ignored(self) -> None:
        note = NoteCreate.model_validate(
            {
                "title": "Т",
                "id": str(uuid4()),
                "position": 1,
                "createdAt": "2026-01-01T00:00:00Z",
            }
        )
        assert note.model_dump() == {
            "title": "Т",
            "body": "",
            "tags": [],
            "status": "todo",
        }

    def test_note_reads_and_writes_camel_case(self) -> None:
        payload = {
            "id": "f62645b0-4b0c-4f41-8125-2d274d988293",
            "title": "Созвон",
            "body": "",
            "tags": ["работа"],
            "status": "in_progress",
            "position": 1024,
            "createdAt": "2026-10-01T09:00:00Z",
            "updatedAt": "2026-10-02T10:30:00Z",
        }
        note = Note.model_validate(payload)

        assert note.created_at == datetime(2026, 10, 1, 9, 0, tzinfo=UTC)
        assert note.model_dump(mode="json") == payload

    def test_note_dates_must_carry_a_time_zone(self) -> None:
        with pytest.raises(ValidationError) as exc:
            Note.model_validate(
                {
                    "id": str(uuid4()),
                    "title": "Т",
                    "body": "",
                    "tags": [],
                    "status": "todo",
                    "position": 1024,
                    "createdAt": "2026-10-01T09:00:00",
                    "updatedAt": "2026-10-01T09:00:00Z",
                }
            )
        assert error_locs(exc) == [("createdAt",)]


class TestNoteUpdate:
    def test_all_fields_optional(self) -> None:
        assert NoteUpdate().model_fields_set == set()

    def test_only_sent_fields_are_set(self) -> None:
        patch = NoteUpdate.model_validate({"tags": [" Дом "]})
        assert patch.model_fields_set == {"tags"}
        assert patch.tags == ["дом"]

    def test_same_rules_as_create(self) -> None:
        with pytest.raises(ValidationError) as exc:
            NoteUpdate(title="   ")
        assert error_locs(exc) == [("title",)]

    @pytest.mark.parametrize("field", ["title", "body", "tags"])
    def test_null_is_rejected(self, field: str) -> None:
        with pytest.raises(ValidationError) as exc:
            NoteUpdate.model_validate({field: None})
        assert error_locs(exc) == [(field,)]


class TestMoveRequest:
    def test_reads_camel_case_and_allows_nulls(self) -> None:
        prev_id = uuid4()
        move = MoveRequest.model_validate({"prevId": str(prev_id), "nextId": None})
        assert (move.prev_id, move.next_id) == (prev_id, None)

    def test_both_neighbours_are_required(self) -> None:
        with pytest.raises(ValidationError) as exc:
            MoveRequest.model_validate({"prevId": None})
        assert error_locs(exc) == [("nextId",)]

    def test_neighbour_must_be_a_uuid(self) -> None:
        with pytest.raises(ValidationError) as exc:
            MoveRequest.model_validate({"prevId": "abc", "nextId": None})
        assert error_locs(exc) == [("prevId",)]

    def test_neighbours_must_differ(self) -> None:
        same = str(uuid4())
        with pytest.raises(ValidationError):
            MoveRequest.model_validate({"prevId": same, "nextId": same})

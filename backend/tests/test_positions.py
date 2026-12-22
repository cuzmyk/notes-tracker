from app.positions import (
    MIN_POSITION_GAP,
    POSITION_STEP,
    position_between,
    renumbered_positions,
)

# Те же случаи, что в frontend/src/features/position.test.ts.


def test_start_of_board_is_first_minus_step() -> None:
    assert position_between(None, 1024) == 0
    assert position_between(None, -2048) == -3072


def test_end_of_board_is_last_plus_step() -> None:
    assert position_between(5120, None) == 5120 + POSITION_STEP


def test_between_neighbours_is_their_average() -> None:
    assert position_between(1024, 2048) == 1536
    assert position_between(1024, 1025) == 1024.5


def test_empty_board_gets_one_step() -> None:
    assert position_between(None, None) == POSITION_STEP


def test_exhausted_gap_requires_renumbering() -> None:
    assert position_between(1024, 1024 + MIN_POSITION_GAP) is None
    assert position_between(1024, 1024) is None


def test_repeated_inserts_into_one_place_end_in_renumbering() -> None:
    prev, next_ = 1024.0, 2048.0
    inserts = 0
    while (position := position_between(prev, next_)) is not None:
        assert prev < position < next_
        prev = position
        inserts += 1
    assert inserts > 10


def test_renumbered_positions_go_in_steps_of_1024() -> None:
    assert renumbered_positions(3) == [1024, 2048, 3072]
    assert renumbered_positions(0) == []

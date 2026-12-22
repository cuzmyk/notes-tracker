"""Порядок карточек — поле position с зазором (docs/adr/0002, docs/contract.md).

Те же правила, что у frontend/src/features/position.ts.
"""

POSITION_STEP = 1024.0
"""Шаг между соседними позициями при заполнении и перенумерации."""

MIN_POSITION_GAP = 1 / 1024
"""Если зазор между соседями не больше этого значения, нужна перенумерация."""


def position_between(prev: float | None, next_: float | None) -> float | None:
    """Позиция между соседями; None вместо соседа — край доски.

    Начало — позиция первой минус шаг, конец — последней плюс шаг, середина — среднее.
    Возвращает None, если зазор исчерпан: тогда все записки перенумеровываются.
    """
    if prev is None and next_ is None:
        return POSITION_STEP
    if prev is None:
        return next_ - POSITION_STEP
    if next_ is None:
        return prev + POSITION_STEP
    if next_ - prev <= MIN_POSITION_GAP:
        return None
    return (prev + next_) / 2


def renumbered_positions(count: int) -> list[float]:
    """Позиции для перенумерации count записок по порядку: 1024, 2048, …"""
    return [(index + 1) * POSITION_STEP for index in range(count)]

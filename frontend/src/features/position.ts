// Порядок карточек — поле position с зазором (docs/adr/0002, docs/contract.md).

/** Шаг между соседними позициями при заполнении и перенумерации. */
export const POSITION_STEP = 1024

/** Если зазор между соседями не больше этого значения, нужна перенумерация. */
export const MIN_POSITION_GAP = 1 / 1024

/**
 * Позиция для карточки между соседями; null вместо соседа — край доски.
 * Начало — позиция первой минус шаг, конец — последней плюс шаг, середина — среднее.
 * Возвращает null, если зазор исчерпан: тогда все карточки перенумеровываются.
 */
export function positionBetween(prev: number | null, next: number | null): number | null {
  if (prev === null && next === null) {
    return POSITION_STEP
  }
  if (prev === null) {
    return (next as number) - POSITION_STEP
  }
  if (next === null) {
    return prev + POSITION_STEP
  }
  if (next - prev <= MIN_POSITION_GAP) {
    return null
  }
  return (prev + next) / 2
}

/** Позиции для перенумерации n карточек по порядку: 1024, 2048, … */
export function renumberedPositions(count: number): number[] {
  return Array.from({ length: count }, (_, index) => (index + 1) * POSITION_STEP)
}

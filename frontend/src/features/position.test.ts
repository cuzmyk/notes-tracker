import { describe, expect, it } from 'vitest'
import { MIN_POSITION_GAP, POSITION_STEP, positionBetween, renumberedPositions } from './position'

describe('positionBetween', () => {
  it('в начало доски — позиция первой карточки минус шаг', () => {
    expect(positionBetween(null, 1024)).toBe(0)
    expect(positionBetween(null, -2048)).toBe(-3072)
  })

  it('в конец доски — позиция последней карточки плюс шаг', () => {
    expect(positionBetween(5120, null)).toBe(5120 + POSITION_STEP)
  })

  it('между соседями — среднее их позиций', () => {
    expect(positionBetween(1024, 2048)).toBe(1536)
    expect(positionBetween(1024, 1025)).toBe(1024.5)
  })

  it('на пустой доске — один шаг', () => {
    expect(positionBetween(null, null)).toBe(POSITION_STEP)
  })

  it('когда зазор исчерпан, требует перенумерации', () => {
    expect(positionBetween(1024, 1024 + MIN_POSITION_GAP)).toBeNull()
    expect(positionBetween(1024, 1024)).toBeNull()
  })

  it('многократная вставка в одно место в итоге требует перенумерации', () => {
    let prev = 1024
    const next = 2048
    let inserts = 0
    for (;;) {
      const position = positionBetween(prev, next)
      if (position === null) break
      expect(position).toBeGreaterThan(prev)
      expect(position).toBeLessThan(next)
      prev = position
      inserts += 1
    }
    expect(inserts).toBeGreaterThan(10)
  })
})

describe('renumberedPositions', () => {
  it('выдаёт позиции с шагом 1024 по порядку', () => {
    expect(renumberedPositions(3)).toEqual([1024, 2048, 3072])
    expect(renumberedPositions(0)).toEqual([])
  })
})

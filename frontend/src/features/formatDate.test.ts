import { describe, expect, it } from 'vitest'
import { formatDate } from './formatDate'

describe('formatDate', () => {
  it('форматирует дату как «25 окт. 2026 г.»', () => {
    expect(formatDate('2026-10-25T12:00:00Z')).toBe('25 окт. 2026 г.')
  })
})

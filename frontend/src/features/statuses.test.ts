import { describe, expect, it } from 'vitest'
import { DEFAULT_STATUS, STATUSES, statusLabel } from './statuses'

describe('statuses', () => {
  it('четыре колонки в порядке контракта, с русскими названиями', () => {
    expect(STATUSES).toEqual([
      { value: 'todo', label: 'К работе' },
      { value: 'in_progress', label: 'В работе' },
      { value: 'review', label: 'На проверке' },
      { value: 'done', label: 'Готово' },
    ])
  })

  it('новая записка по умолчанию — «К работе»', () => {
    expect(DEFAULT_STATUS).toBe('todo')
    expect(statusLabel(DEFAULT_STATUS)).toBe('К работе')
  })

  it('statusLabel — название колонки по значению', () => {
    expect(statusLabel('review')).toBe('На проверке')
  })
})

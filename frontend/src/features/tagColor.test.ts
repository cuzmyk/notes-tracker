import { describe, expect, it } from 'vitest'
import { TAG_COLORS, tagColor } from './tagColor'

describe('tagColor', () => {
  it('один и тот же тег — всегда один цвет из палитры', () => {
    expect(tagColor('работа')).toBe(tagColor('работа'))
    expect(TAG_COLORS).toContain(tagColor('работа'))
  })

  it('теги начальных данных расходятся хотя бы по трём цветам', () => {
    const tags = ['работа', 'срочно', 'дом', 'покупки', 'идеи', 'учёба', 'здоровье', 'финансы']

    expect(new Set(tags.map(tagColor)).size).toBeGreaterThanOrEqual(3)
  })
})

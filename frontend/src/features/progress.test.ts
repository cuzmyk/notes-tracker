import { describe, expect, it } from 'vitest'
import { makeNote } from '../test/makeNote'
import { tagProgress } from './progress'

describe('tagProgress', () => {
  it('по каждому тегу — сколько записок с ним в «Готово» из всех с ним', () => {
    const notes = [
      makeNote({ tags: ['дом', 'работа'], status: 'done' }),
      makeNote({ tags: ['работа'], status: 'in_progress' }),
      makeNote({ tags: ['работа'], status: 'done' }),
      makeNote({ tags: ['дом'], status: 'review' }),
      makeNote({ tags: [], status: 'done' }),
    ]

    expect(tagProgress(notes, ['дом', 'работа'])).toEqual([
      { tag: 'дом', done: 1, total: 2 },
      { tag: 'работа', done: 2, total: 3 },
    ])
  })

  it('теги — в порядке переданного списка', () => {
    const notes = [makeNote({ tags: ['а', 'б'] })]

    expect(tagProgress(notes, ['б', 'а']).map((item) => item.tag)).toEqual(['б', 'а'])
  })

  it('тег без записок — 0 из 0', () => {
    expect(tagProgress([], ['дом'])).toEqual([{ tag: 'дом', done: 0, total: 0 }])
  })
})

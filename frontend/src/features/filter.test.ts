import { describe, expect, it } from 'vitest'
import { makeNote } from '../test/makeNote'
import { collectTags, filterNotes } from './filter'

// Эти случаи — образец для тестов фильтра ?tags= на бэке (урок 12).

const work = makeNote({ title: 'Работа', tags: ['работа'] })
const urgent = makeNote({ title: 'Срочно', tags: ['срочно'] })
const both = makeNote({ title: 'Оба', tags: ['срочно', 'работа'] })
const home = makeNote({ title: 'Дом', tags: ['дом'] })
const untagged = makeNote({ title: 'Без тегов', tags: [] })
const notes = [work, urgent, both, home, untagged]

describe('collectTags', () => {
  it('собирает теги всех записок без повторов и по алфавиту', () => {
    expect(collectTags(notes)).toEqual(['дом', 'работа', 'срочно'])
  })

  it('для пустого списка возвращает пустой массив', () => {
    expect(collectTags([])).toEqual([])
  })

  it('сортирует по кодам символов: ё идёт после я', () => {
    const tagged = [makeNote({ tags: ['ёлка', 'яблоко', 'ель'] })]
    expect(collectTags(tagged)).toEqual(['ель', 'яблоко', 'ёлка'])
  })
})

describe('filterNotes', () => {
  it('без выбранных тегов возвращает все записки', () => {
    expect(filterNotes(notes, [])).toEqual(notes)
  })

  it('по одному тегу оставляет только записки с ним', () => {
    expect(filterNotes(notes, ['работа'])).toEqual([work, both])
  })

  it('по двум тегам работает как «любой из выбранных»', () => {
    expect(filterNotes(notes, ['работа', 'срочно'])).toEqual([work, urgent, both])
  })

  it('сохраняет исходный порядок записок', () => {
    expect(filterNotes([both, work], ['работа'])).toEqual([both, work])
  })

  it('по тегу, которого нет ни у одной записки, возвращает пустой список', () => {
    expect(filterNotes(notes, ['отпуск'])).toEqual([])
  })

  it('записка без тегов не проходит ни один фильтр', () => {
    expect(filterNotes([untagged], ['дом'])).toEqual([])
  })

  it('не меняет исходный массив', () => {
    const copy = [...notes]
    filterNotes(notes, ['дом'])
    expect(notes).toEqual(copy)
  })
})

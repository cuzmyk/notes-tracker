import { describe, expect, it } from 'vitest'
import { makeNote } from '../test/makeNote'
import {
  addTags,
  draftFromNote,
  emptyDraft,
  hasErrors,
  isDraftChanged,
  normalizeDraft,
  validateNoteDraft,
} from './noteDraft'

const valid = { title: 'Заголовок', body: '', tags: ['работа'] }

describe('validateNoteDraft', () => {
  it('корректный черновик — без ошибок', () => {
    expect(validateNoteDraft(valid)).toEqual({})
    expect(hasErrors(validateNoteDraft(valid))).toBe(false)
  })

  it('пустой заголовок и заголовок из пробелов — ошибка', () => {
    expect(validateNoteDraft({ ...valid, title: '' }).title).toBe('Введите заголовок')
    expect(validateNoteDraft({ ...valid, title: '   ' }).title).toBe('Введите заголовок')
  })

  it('заголовок 120 символов — можно, 121 — ошибка', () => {
    expect(validateNoteDraft({ ...valid, title: 'я'.repeat(120) }).title).toBeUndefined()
    expect(validateNoteDraft({ ...valid, title: 'я'.repeat(121) }).title).toBe(
      'Заголовок — не длиннее 120 символов',
    )
  })

  it('пробелы по краям заголовка не считаются', () => {
    expect(validateNoteDraft({ ...valid, title: `  ${'я'.repeat(120)}  ` }).title).toBeUndefined()
  })

  it('текст длиннее 5000 символов — ошибка', () => {
    expect(validateNoteDraft({ ...valid, body: 'а'.repeat(5000) }).body).toBeUndefined()
    expect(validateNoteDraft({ ...valid, body: 'а'.repeat(5001) }).body).toBe(
      'Текст — не длиннее 5000 символов',
    )
  })

  it('10 тегов — можно, 11 — ошибка', () => {
    const tags = (count: number) => Array.from({ length: count }, (_, i) => `тег${i}`)
    expect(validateNoteDraft({ ...valid, tags: tags(10) }).tags).toBeUndefined()
    expect(validateNoteDraft({ ...valid, tags: tags(11) }).tags).toBe('Не больше 10 тегов')
  })

  it('тег в 30 символов — можно, в 31 — ошибка', () => {
    expect(validateNoteDraft({ ...valid, tags: ['т'.repeat(30)] }).tags).toBeUndefined()
    expect(validateNoteDraft({ ...valid, tags: ['т'.repeat(31)] }).tags).toBe(
      `Тег «${'т'.repeat(31)}» длиннее 30 символов`,
    )
  })

  it('лимит тегов проверяется после удаления дублей', () => {
    const tags = [...Array.from({ length: 10 }, (_, i) => `тег${i}`), 'ТЕГ0']
    expect(validateNoteDraft({ ...valid, tags }).tags).toBeUndefined()
  })
})

describe('addTags', () => {
  it('разбирает ввод через запятую, обрезает пробелы и приводит к нижнему регистру', () => {
    expect(addTags([], ' Работа, СРОЧНО ,дом')).toEqual(['работа', 'срочно', 'дом'])
  })

  it('пропускает пустые части и уже добавленные теги', () => {
    expect(addTags(['работа'], 'работа,, Работа , дом')).toEqual(['работа', 'дом'])
  })
})

describe('normalizeDraft', () => {
  it('обрезает заголовок, нормализует теги и не трогает текст', () => {
    expect(normalizeDraft({ title: '  Т  ', body: '  текст \n', tags: [' А ', 'а', 'Б'] })).toEqual({
      title: 'Т',
      body: '  текст \n',
      tags: ['а', 'б'],
    })
  })
})

describe('isDraftChanged', () => {
  it('сравнивает черновик с исходной запиской', () => {
    const original = draftFromNote(makeNote({ title: 'Т', body: 'Б', tags: ['а'] }))
    expect(isDraftChanged({ ...original }, original)).toBe(false)
    expect(isDraftChanged({ ...original, title: 'Т2' }, original)).toBe(true)
    expect(isDraftChanged({ ...original, tags: ['а', 'б'] }, original)).toBe(true)
    expect(isDraftChanged(emptyDraft, emptyDraft)).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import notes from './notes.json'

// Проверяет моковые данные на соответствие docs/contract.md.
// В уроке 12 этот файл станет начальными данными бэка.

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
const length = (value: string) => [...value].length

describe('notes.json', () => {
  it('содержит 20 записок', () => {
    expect(notes).toHaveLength(20)
  })

  it('id — валидные UUID v4 без повторов', () => {
    const ids = notes.map((note) => note.id)
    for (const id of ids) {
      expect(id).toMatch(UUID_V4)
    }
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(notes)('записка $id соответствует контракту', (note) => {
    expect(Object.keys(note).sort()).toEqual(
      ['body', 'createdAt', 'id', 'position', 'tags', 'title', 'updatedAt'].sort(),
    )

    expect(note.title).toBe(note.title.trim())
    expect(length(note.title)).toBeGreaterThanOrEqual(1)
    expect(length(note.title)).toBeLessThanOrEqual(120)

    expect(length(note.body)).toBeLessThanOrEqual(5000)

    expect(note.tags.length).toBeLessThanOrEqual(10)
    expect(new Set(note.tags).size).toBe(note.tags.length)
    for (const tag of note.tags) {
      expect(tag).toBe(tag.trim().toLowerCase())
      expect(length(tag)).toBeGreaterThanOrEqual(1)
      expect(length(tag)).toBeLessThanOrEqual(30)
    }

    expect(Number.isFinite(note.position)).toBe(true)

    expect(note.createdAt).toMatch(ISO_UTC)
    expect(note.updatedAt).toMatch(ISO_UTC)
    expect(Date.parse(note.updatedAt)).toBeGreaterThanOrEqual(Date.parse(note.createdAt))
  })

  it('позиции — 1024, 2048, … без повторов', () => {
    const positions = notes.map((note) => note.position).sort((a, b) => a - b)
    expect(positions).toEqual(notes.map((_, index) => (index + 1) * 1024))
  })

  it('всего от 6 до 8 разных тегов', () => {
    const tags = new Set(notes.flatMap((note) => note.tags))
    expect(tags.size).toBeGreaterThanOrEqual(6)
    expect(tags.size).toBeLessThanOrEqual(8)
  })

  it('есть все краевые случаи', () => {
    expect(notes.some((note) => note.body === '')).toBe(true)
    expect(notes.some((note) => length(note.title) === 120)).toBe(true)
    expect(notes.some((note) => note.tags.length === 0)).toBe(true)
    expect(notes.some((note) => note.tags.length === 8)).toBe(true)
    expect(notes.some((note) => note.body.split('\n\n').length >= 3)).toBe(true)
  })
})

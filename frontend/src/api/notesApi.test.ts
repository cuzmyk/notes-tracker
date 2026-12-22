import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Note } from './notesApi'
import {
  createNote,
  deleteNote,
  listNotes,
  moveNote,
  NoteNotFoundError,
  NoteValidationError,
  updateNote,
} from './notesApi'

const STORAGE_KEY = 'notes-tracker:notes'
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function store(notes: Note[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
}

function note(id: string, position: number, title = id): Note {
  return {
    id,
    title,
    body: '',
    tags: [],
    position,
    createdAt: '2026-10-25T09:00:00Z',
    updatedAt: '2026-10-25T09:00:00Z',
  }
}

const positions = (notes: Note[]) => Object.fromEntries(notes.map((n) => [n.id, n.position]))

describe('notesApi', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T10:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('listNotes', () => {
    it('при пустом хранилище заполняет его из моков', async () => {
      const notes = await listNotes()

      expect(notes).toHaveLength(20)
      expect(notes.map((n) => n.position)).toEqual([...notes.map((n) => n.position)].sort((a, b) => a - b))
      expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    })

    it('при повреждённом JSON заполняет хранилище заново, а не падает', async () => {
      localStorage.setItem(STORAGE_KEY, '{не json')

      expect(await listNotes()).toHaveLength(20)
    })

    it('при данных неверной формы заполняет хранилище заново', async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([{ id: 1 }]))

      expect(await listNotes()).toHaveLength(20)
    })

    it('возвращает копии: правка результата не меняет хранилище', async () => {
      store([note('a', 1024)])
      const [first] = await listNotes()
      first.title = 'изменено'
      first.tags.push('тег')

      const [again] = await listNotes()
      expect(again.title).toBe('a')
      expect(again.tags).toEqual([])
    })
  })

  describe('createNote', () => {
    it('выдаёт id и даты, ставит записку в начало доски', async () => {
      store([note('a', 1024), note('b', 2048)])

      const created = await createNote({ title: 'Новая', body: 'текст', tags: ['дом'] })

      expect(created.id).toMatch(UUID_V4)
      expect(created.createdAt).toBe('2026-12-22T10:00:00.000Z')
      expect(created.updatedAt).toBe(created.createdAt)
      expect(created.position).toBe(0)
      expect((await listNotes()).map((n) => n.id)).toEqual([created.id, 'a', 'b'])
    })

    it('на пустой доске даёт позицию 1024', async () => {
      store([])

      expect((await createNote({ title: 'Первая', body: '', tags: [] })).position).toBe(1024)
    })

    it('нормализует заголовок и теги, как сервер', async () => {
      store([])

      const created = await createNote({ title: '  Т  ', body: ' б ', tags: [' Дом', 'дом', 'РАБОТА '] })

      expect(created.title).toBe('Т')
      expect(created.body).toBe(' б ')
      expect(created.tags).toEqual(['дом', 'работа'])
    })

    it('отклоняет невалидные данные и ничего не сохраняет', async () => {
      store([])

      await expect(createNote({ title: ' ', body: '', tags: [] })).rejects.toBeInstanceOf(
        NoteValidationError,
      )
      expect(await listNotes()).toEqual([])
    })
  })

  describe('updateNote', () => {
    it('меняет поля и updatedAt, не трогая createdAt и position', async () => {
      store([note('a', 1024)])

      const updated = await updateNote('a', { title: 'Новый заголовок' })

      expect(updated.title).toBe('Новый заголовок')
      expect(updated.updatedAt).toBe('2026-12-22T10:00:00.000Z')
      expect(updated.createdAt).toBe('2026-10-25T09:00:00Z')
      expect(updated.position).toBe(1024)
      expect((await listNotes())[0].title).toBe('Новый заголовок')
    })

    it('для несуществующей записки — NoteNotFoundError', async () => {
      store([])

      await expect(updateNote('нет', { title: 'x' })).rejects.toBeInstanceOf(NoteNotFoundError)
    })
  })

  describe('deleteNote', () => {
    it('удаляет записку', async () => {
      store([note('a', 1024), note('b', 2048)])

      await deleteNote('a')

      expect((await listNotes()).map((n) => n.id)).toEqual(['b'])
    })

    it('для несуществующей записки — NoteNotFoundError', async () => {
      store([])

      await expect(deleteNote('нет')).rejects.toBeInstanceOf(NoteNotFoundError)
    })
  })

  describe('moveNote', () => {
    beforeEach(() => {
      store([note('a', 1024), note('b', 2048), note('c', 3072), note('d', 4096)])
    })

    it('между соседями — среднее позиций, остальные записки не меняются', async () => {
      const moved = await moveNote('d', { prevId: 'a', nextId: 'b' })

      expect(moved.position).toBe(1536)
      expect(positions(await listNotes())).toEqual({ a: 1024, d: 1536, b: 2048, c: 3072 })
    })

    it('в начало и в конец доски', async () => {
      await moveNote('c', { prevId: null, nextId: 'a' })
      await moveNote('a', { prevId: 'd', nextId: null })

      expect((await listNotes()).map((n) => n.id)).toEqual(['c', 'b', 'd', 'a'])
      expect(positions(await listNotes())).toEqual({ c: 0, b: 2048, d: 4096, a: 5120 })
    })

    it('не меняет updatedAt', async () => {
      const moved = await moveNote('d', { prevId: null, nextId: 'a' })

      expect(moved.updatedAt).toBe('2026-10-25T09:00:00Z')
    })

    it('когда зазор исчерпан, перенумеровывает все записки в новом порядке', async () => {
      store([note('a', 1024), note('b', 1024 + 1 / 2048), note('c', 3072)])

      await moveNote('c', { prevId: 'a', nextId: 'b' })

      const notes = await listNotes()
      expect(notes.map((n) => n.id)).toEqual(['a', 'c', 'b'])
      expect(notes.map((n) => n.position)).toEqual([1024, 2048, 3072])
    })

    it('для неизвестной записки или соседа — NoteNotFoundError', async () => {
      await expect(moveNote('нет', { prevId: null, nextId: 'a' })).rejects.toBeInstanceOf(
        NoteNotFoundError,
      )
      await expect(moveNote('a', { prevId: 'нет', nextId: null })).rejects.toBeInstanceOf(
        NoteNotFoundError,
      )
    })
  })

  it('изменения переживают «перезагрузку»: всё читается из хранилища', async () => {
    store([])
    const created = await createNote({ title: 'Сохранится', body: '', tags: [] })

    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as Note[]
    expect(raw.map((n) => n.id)).toEqual([created.id])
  })
})

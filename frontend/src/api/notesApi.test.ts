import { describe, expect, it, vi } from 'vitest'
import { installFakeApi, validationError } from '../test/fakeApi'
import { makeNote } from '../test/makeNote'
import {
  ApiError,
  createNote,
  deleteNote,
  listNotes,
  listTags,
  moveNote,
  NoteNotFoundError,
  NoteValidationError,
  updateNote,
} from './notesApi'

const draft = { title: 'Новая', body: 'текст', tags: ['дом'] }

describe('notesApi: запросы', () => {
  it('listNotes без тегов — GET /api/notes, с тегами — ?tags= через запятую', async () => {
    const api = installFakeApi([makeNote({ tags: ['дом'] }), makeNote({ tags: ['работа'] })])

    expect(await listNotes()).toHaveLength(2)
    expect(await listNotes(['дом', 'отпуск'])).toHaveLength(1)

    expect(api.fetch.mock.calls.map(([url]) => decodeURIComponent(String(url)))).toEqual([
      '/api/notes',
      '/api/notes?tags=дом,отпуск',
    ])
  })

  it('listTags — GET /api/tags', async () => {
    installFakeApi([makeNote({ tags: ['работа', 'дом'] })])

    expect(await listTags()).toEqual(['дом', 'работа'])
  })

  it('createNote — POST с JSON-телом, возвращает записку сервера', async () => {
    const api = installFakeApi()

    const note = await createNote(draft)

    expect(api.requests).toEqual([{ method: 'POST', path: '/api/notes', body: draft }])
    expect(api.fetch.mock.calls[0][1]?.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(note).toMatchObject({ ...draft, status: 'todo', position: 1024 })
    expect(note.id).toEqual(expect.any(String))
  })

  it('createNote со статусом — статус в теле запроса', async () => {
    const api = installFakeApi()

    const note = await createNote(draft, 'review')

    expect(api.requests).toEqual([
      { method: 'POST', path: '/api/notes', body: { ...draft, status: 'review' } },
    ])
    expect(note.status).toBe('review')
  })

  it('updateNote — PATCH /api/notes/{id}', async () => {
    const existing = makeNote()
    const api = installFakeApi([existing])

    const note = await updateNote(existing.id, draft)

    expect(api.requests).toEqual([
      { method: 'PATCH', path: `/api/notes/${existing.id}`, body: draft },
    ])
    expect(note.title).toBe('Новая')
  })

  it('deleteNote — DELETE /api/notes/{id}, ответ без тела', async () => {
    const existing = makeNote()
    const api = installFakeApi([existing])

    await expect(deleteNote(existing.id)).resolves.toBeUndefined()

    expect(api.requests).toEqual([
      { method: 'DELETE', path: `/api/notes/${existing.id}`, body: undefined },
    ])
    expect(api.notes()).toEqual([])
  })

  it('moveNote — POST /api/notes/{id}/move с соседями', async () => {
    const [first, second] = [makeNote({ position: 1024 }), makeNote({ position: 2048 })]
    const api = installFakeApi([first, second])

    const moved = await moveNote(first.id, { prevId: second.id, nextId: null })

    expect(api.requests).toEqual([
      {
        method: 'POST',
        path: `/api/notes/${first.id}/move`,
        body: { prevId: second.id, nextId: null },
      },
    ])
    expect(moved.position).toBe(3072)
  })

  it('moveNote со статусом — перенос в другую колонку', async () => {
    const note = makeNote({ status: 'todo' })
    const api = installFakeApi([note])

    const moved = await moveNote(note.id, { status: 'done', prevId: null, nextId: null })

    expect(api.requests[0].body).toEqual({ status: 'done', prevId: null, nextId: null })
    expect(moved.status).toBe('done')
  })
})

describe('notesApi: ошибки', () => {
  it('404 — NoteNotFoundError', async () => {
    installFakeApi()

    await expect(
      updateNote('00000000-0000-4000-8000-000000000000', draft),
    ).rejects.toBeInstanceOf(NoteNotFoundError)
    await expect(deleteNote('нет')).rejects.toBeInstanceOf(NoteNotFoundError)
  })

  it('422 — NoteValidationError с текстом проверки фронта у нужного поля', async () => {
    const api = installFakeApi()
    api.respondOnce('POST', '/api/notes', () => validationError('tags'))
    const tooManyTags = Array.from({ length: 11 }, (_, index) => `т${index}`)

    const error = await createNote({ ...draft, tags: tooManyTags }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(NoteValidationError)
    expect((error as NoteValidationError).errors).toEqual({ tags: 'Не больше 10 тегов' })
  })

  it('422 по правилу, которого фронт не знает, — общая фраза у поля', async () => {
    const api = installFakeApi()
    api.respondOnce('POST', '/api/notes', () => validationError('title'))

    const error = await createNote(draft).catch((caught: unknown) => caught)

    expect((error as NoteValidationError).errors).toEqual({ title: 'Сервер не принял это значение' })
  })

  it('422 без пути к полю формы — ApiError', async () => {
    const api = installFakeApi()
    api.respondOnce(
      'POST',
      '/api/notes',
      () => new Response(JSON.stringify({ detail: [] }), { status: 422 }),
    )

    await expect(createNote(draft)).rejects.toMatchObject({ name: 'ApiError', status: 422 })
  })

  it('500 и сбой сети — ApiError', async () => {
    const api = installFakeApi()
    api.respondOnce('GET', '/api/notes', () => new Response(null, { status: 500 }))
    await expect(listNotes()).rejects.toMatchObject({ name: 'ApiError', status: 500 })

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const error = await listTags().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
  })
})

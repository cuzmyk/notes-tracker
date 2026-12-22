import { vi } from 'vitest'
import type { Note } from '../api/notesApi'
import { type NoteDraft, normalizeDraft, validateNoteDraft } from '../features/noteDraft'

// Поддельный бэк для тестов страниц: подменяет fetch и ведёт себя как API из
// docs/contract.md (эталон — backend/app). Хранит записки в памяти теста.

export interface FakeRequest {
  method: string
  path: string
  body: unknown
}

export interface FakeApi {
  fetch: ReturnType<typeof vi.fn<typeof fetch>>
  /** Записки «на сервере» по position. */
  notes(): Note[]
  /** Запросы, которые получил «сервер», по порядку. */
  requests: FakeRequest[]
  /** Следующий запрос с таким методом и путём получит этот ответ. */
  respondOnce(method: string, path: string | RegExp, response: () => Response): void
  /** Запрос с таким методом и путём не завершится, пока не вызвать release(). */
  hold(method: string, path: string | RegExp): { release: () => void }
}

const STEP = 1024
const NOW = '2026-12-22T12:00:00Z'

/** Создаёт поддельный API и подставляет его вместо глобального fetch. */
export function installFakeApi(initial: Note[] = []): FakeApi {
  let store = initial.map(cloneNote)
  const requests: FakeRequest[] = []
  type Reply = (request: FakeRequest, query: URLSearchParams) => Promise<Response>
  const overrides: Array<{ method: string; path: string | RegExp; reply: Reply }> = []

  const sorted = () => [...store].sort((a, b) => a.position - b.position)
  const find = (id: unknown) => store.find((note) => note.id === id)

  function handle({ method, path, body }: FakeRequest, query: URLSearchParams): Response {
    if (method === 'GET' && path === '/api/notes') {
      const tags = (query.get('tags') ?? '').split(',').filter(Boolean)
      const notes = tags.length ? sorted().filter((n) => n.tags.some((t) => tags.includes(t))) : sorted()
      return json(200, notes)
    }
    if (method === 'GET' && path === '/api/tags') {
      return json(200, [...new Set(store.flatMap((note) => note.tags))].sort())
    }
    if (method === 'POST' && path === '/api/notes') {
      const draft = checked(body as NoteDraft)
      if (draft instanceof Response) return draft
      const first = sorted()[0]
      const note: Note = {
        id: crypto.randomUUID(),
        ...draft,
        position: first ? first.position - STEP : STEP,
        createdAt: NOW,
        updatedAt: NOW,
      }
      store.push(note)
      return json(201, note)
    }

    const [, id, action] = path.match(/^\/api\/notes\/([^/]+)(?:\/(move))?$/) ?? []
    const note = find(id)
    if (!id) return json(404, { detail: 'Not Found' })
    if (!note) return json(404, { detail: 'Note not found' })

    if (method === 'PATCH' && !action) {
      const draft = checked({ ...note, ...(body as Partial<NoteDraft>) })
      if (draft instanceof Response) return draft
      Object.assign(note, draft, { updatedAt: NOW })
      return json(200, note)
    }
    if (method === 'DELETE' && !action) {
      store = store.filter((other) => other !== note)
      return new Response(null, { status: 204 })
    }
    if (method === 'POST' && action === 'move') {
      const { prevId, nextId } = body as { prevId: string | null; nextId: string | null }
      const prev = prevId === null ? null : find(prevId)
      const next = nextId === null ? null : find(nextId)
      if (prev === undefined || next === undefined) return json(404, { detail: 'Note not found' })
      note.position =
        prev && next ? (prev.position + next.position) / 2 : prev ? prev.position + STEP : next ? next.position - STEP : STEP
      return json(200, note)
    }
    return json(405, { detail: 'Method Not Allowed' })
  }

  const fakeFetch = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    const request = { method, path: url.pathname, body }
    requests.push(request)

    const index = overrides.findIndex(
      (o) => o.method === method && (typeof o.path === 'string' ? o.path === request.path : o.path.test(request.path)),
    )
    if (index !== -1) {
      const [override] = overrides.splice(index, 1)
      return override.reply(request, url.searchParams)
    }
    return handle(request, url.searchParams)
  })
  vi.stubGlobal('fetch', fakeFetch)

  return {
    fetch: fakeFetch,
    notes: () => sorted().map(cloneNote),
    requests,
    respondOnce(method, path, response) {
      overrides.push({ method, path, reply: async () => response() })
    },
    hold(method, path) {
      let release = () => {}
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      overrides.push({
        method,
        path,
        reply: async (request, query) => {
          await gate
          return handle(request, query)
        },
      })
      return { release: () => release() }
    },
  }
}

/** Ответ 422 в формате FastAPI с путём к полю. */
export function validationError(field: 'title' | 'body' | 'tags', msg = 'Invalid value'): Response {
  return json(422, { detail: [{ type: 'value_error', loc: ['body', field], msg }] })
}

function checked(input: NoteDraft): NoteDraft | Response {
  const draft = normalizeDraft(input)
  const errors = validateNoteDraft(draft)
  const fields = (['title', 'body', 'tags'] as const).filter((field) => errors[field])
  if (fields.length > 0) {
    return json(422, {
      detail: fields.map((field) => ({ type: 'value_error', loc: ['body', field], msg: errors[field] })),
    })
  }
  return draft
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function cloneNote(note: Note): Note {
  return { ...note, tags: [...note.tags] }
}

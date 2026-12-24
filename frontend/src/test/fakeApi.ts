import { vi } from 'vitest'
import type { Note } from '../api/notesApi'
import { type NoteDraft, normalizeDraft, validateNoteDraft } from '../features/noteDraft'

// Поддельный бэк для тестов страниц: подменяет fetch и ведёт себя как API из
// docs/contract.md (эталон — backend/app). Хранит записки в памяти теста.
// Без опции users токен не нужен и записки общие — как до урока 14. С users —
// вход, регистрация, /api/me, записки у каждого свои, без токена — 401.

export interface FakeRequest {
  method: string
  path: string
  body: unknown
  /** Токен из заголовка Authorization, если он был. */
  token?: string
}

export interface FakeUser {
  email: string
  password: string
  notes?: Note[]
}

export interface FakeApiOptions {
  users?: FakeUser[]
}

export interface FakeApi {
  fetch: ReturnType<typeof vi.fn<typeof fetch>>
  /** Записки «на сервере» по position; с users — записки этого пользователя. */
  notes(email?: string): Note[]
  /** Все выданные токены перестают действовать — как истёкший срок. */
  expireTokens(): void
  /** Запросы, которые получил «сервер», по порядку. */
  requests: FakeRequest[]
  /** Следующий запрос с таким методом и путём получит этот ответ. */
  respondOnce(method: string, path: string | RegExp, response: () => Response): void
  /** Запрос с таким методом и путём не завершится, пока не вызвать release(). */
  hold(method: string, path: string | RegExp): { release: () => void }
}

const STEP = 1024
const NOW = '2026-12-22T12:00:00Z'

interface MoveBody {
  prevId: string | null
  nextId: string | null
  status?: Note['status'] | null
}

/** Создаёт поддельный API и подставляет его вместо глобального fetch. */
export function installFakeApi(initial: Note[] = [], options: FakeApiOptions = {}): FakeApi {
  const withAuth = options.users !== undefined
  // Записки по email владельца; без users — один общий ящик под ключом ''.
  const accounts = new Map<string, { password: string; notes: Note[] }>()
  for (const user of options.users ?? []) {
    accounts.set(user.email, { password: user.password, notes: (user.notes ?? []).map(cloneNote) })
  }
  if (!withAuth) accounts.set('', { password: '', notes: initial.map(cloneNote) })
  const tokens = new Map<string, string>()
  let issued = 0
  const requests: FakeRequest[] = []
  type Reply = (request: FakeRequest, query: URLSearchParams) => Promise<Response>
  const overrides: Array<{ method: string; path: string | RegExp; reply: Reply }> = []

  const sortedOf = (email: string) =>
    [...(accounts.get(email)?.notes ?? [])].sort((a, b) => a.position - b.position)

  function handle(request: FakeRequest, query: URLSearchParams): Response {
    const { method, path, body, token } = request
    if (method === 'POST' && path === '/api/auth/register') {
      const { email: raw, password } = body as { email: string; password: string }
      const email = raw.trim().toLowerCase()
      if (accounts.has(email)) return json(409, { detail: 'Email already registered' })
      if ([...password].length < 8) return validationErrorAt('password')
      accounts.set(email, { password, notes: [] })
      return json(201, { id: `user-${email}`, email })
    }
    if (method === 'POST' && path === '/api/auth/login') {
      const { username, password } = body as { username: string; password: string }
      const email = username.trim().toLowerCase()
      if (accounts.get(email)?.password !== password || !withAuth) {
        return json(401, { detail: 'Incorrect email or password' })
      }
      const issuedToken = `token-${++issued}`
      tokens.set(issuedToken, email)
      return json(200, { access_token: issuedToken, token_type: 'bearer' })
    }

    const owner = withAuth ? (token ? tokens.get(token) : undefined) : ''
    if (owner === undefined) return json(401, { detail: 'Not authenticated' })
    const account = accounts.get(owner)!
    const sorted = () => sortedOf(owner)
    const find = (id: unknown) => account.notes.find((note) => note.id === id)

    if (method === 'GET' && path === '/api/me') {
      return json(200, { id: `user-${owner}`, email: owner })
    }
    if (method === 'GET' && path === '/api/notes') {
      const tags = (query.get('tags') ?? '').split(',').filter(Boolean)
      const notes = tags.length ? sorted().filter((n) => n.tags.some((t) => tags.includes(t))) : sorted()
      return json(200, notes)
    }
    if (method === 'GET' && path === '/api/tags') {
      return json(200, [...new Set(account.notes.flatMap((note) => note.tags))].sort())
    }
    if (method === 'POST' && path === '/api/notes') {
      const draft = checked(body as NoteDraft)
      if (draft instanceof Response) return draft
      // Новая записка встаёт первой в своей колонке (docs/contract.md).
      const status = (body as { status?: Note['status'] }).status ?? 'todo'
      const first = sorted().find((other) => other.status === status)
      const note: Note = {
        id: crypto.randomUUID(),
        ...draft,
        status,
        position: first ? first.position - STEP : STEP,
        createdAt: NOW,
        updatedAt: NOW,
      }
      account.notes.push(note)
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
      account.notes = account.notes.filter((other) => other !== note)
      return new Response(null, { status: 204 })
    }
    if (method === 'POST' && action === 'move') {
      const { prevId, nextId, status } = body as MoveBody
      const prev = prevId === null ? null : find(prevId)
      const next = nextId === null ? null : find(nextId)
      if (prev === undefined || next === undefined) return json(404, { detail: 'Note not found' })
      // Соседи — из целевой колонки (docs/adr/0005).
      const target = status ?? note.status
      if (prev && prev.status !== target) return validationErrorAt('prevId')
      if (next && next.status !== target) return validationErrorAt('nextId')
      note.status = target
      note.position =
        prev && next ? (prev.position + next.position) / 2 : prev ? prev.position + STEP : next ? next.position - STEP : STEP
      return json(200, note)
    }
    return json(405, { detail: 'Method Not Allowed' })
  }

  const fakeFetch = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init?.method ?? 'GET'
    const body =
      typeof init?.body === 'string'
        ? JSON.parse(init.body)
        : init?.body instanceof URLSearchParams
          ? Object.fromEntries(init.body)
          : undefined
    const authorization = new Headers(init?.headers).get('Authorization')
    const token = authorization?.startsWith('Bearer ') ? authorization.slice('Bearer '.length) : undefined
    const request: FakeRequest = { method, path: url.pathname, body, token }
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
    notes: (email = withAuth ? (options.users?.[0]?.email ?? '') : '') => sortedOf(email).map(cloneNote),
    expireTokens: () => tokens.clear(),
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
  return validationErrorAt(field, msg)
}

export function validationErrorAt(field: string, msg = 'Invalid value'): Response {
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

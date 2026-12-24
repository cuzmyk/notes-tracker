import { type NoteDraft, type NoteDraftErrors, validateNoteDraft } from '../features/noteDraft'
import { ApiError, apiFetch } from './client'
import type { components } from './schema'

// Записки и теги (таблица эндпоинтов — docs/contract.md). Запросы — только через
// apiFetch (client.ts): токен и 401 разбирает она, здесь — 404 и 422 записок.

export { ApiError } from './client'

/** Записка — тип из схемы API (docs/openapi.json → npm run gen:api), руками не описывается. */
export type Note = components['schemas']['Note']
/** Колонка и новые соседи записки в ней (полный список колонки); null — край колонки. */
export type MoveTarget = components['schemas']['MoveRequest']

type ValidationErrorItem = components['schemas']['ValidationError']

export class NoteNotFoundError extends Error {
  constructor() {
    super('Note not found')
    this.name = 'NoteNotFoundError'
  }
}

/** 422: ошибки по полям формы. */
export class NoteValidationError extends Error {
  readonly errors: NoteDraftErrors

  constructor(errors: NoteDraftErrors) {
    super('Validation failed')
    this.name = 'NoteValidationError'
    this.errors = errors
  }
}

export async function listNotes(tags: readonly string[] = []): Promise<Note[]> {
  const query = tags.length > 0 ? `?${new URLSearchParams({ tags: tags.join(',') })}` : ''
  return (await request(`/notes${query}`)).json()
}

export async function listTags(): Promise<string[]> {
  return (await request('/tags')).json()
}

/** Новая записка встаёт первой в колонке status; без status — в «К работе» (решает сервер). */
export async function createNote(draft: NoteDraft, status?: Note['status']): Promise<Note> {
  const json = status ? { ...draft, status } : draft
  return (await request('/notes', { method: 'POST', json, draft })).json()
}

export async function updateNote(id: string, draft: NoteDraft): Promise<Note> {
  return (await request(`/notes/${id}`, { method: 'PATCH', json: draft, draft })).json()
}

export async function deleteNote(id: string): Promise<void> {
  await request(`/notes/${id}`, { method: 'DELETE' })
}

export async function moveNote(id: string, target: MoveTarget): Promise<Note> {
  return (await request(`/notes/${id}/move`, { method: 'POST', json: target })).json()
}

interface RequestOptions {
  method?: string
  json?: unknown
  /** Черновик формы: по нему ответ 422 превращается в ошибки полей. */
  draft?: NoteDraft
}

async function request(path: string, { method = 'GET', json, draft }: RequestOptions = {}) {
  const response = await apiFetch(path, { method, json })
  if (response.ok) {
    return response
  }
  if (response.status === 404) {
    throw new NoteNotFoundError()
  }
  if (response.status === 422 && draft) {
    const body: { detail?: ValidationErrorItem[] } = await response.json().catch(() => ({}))
    const errors = fieldErrors(body.detail ?? [], draft)
    if (Object.keys(errors).length > 0) {
      throw new NoteValidationError(errors)
    }
  }
  throw new ApiError(response.status, `HTTP ${response.status}`)
}

const FIELDS = ['title', 'body', 'tags'] as const
const SERVER_REJECTED = 'Сервер не принял это значение'

/**
 * Ошибки 422 по полям формы. Текст — как у проверки на фронте (правила общие,
 * docs/contract.md); если фронт ошибки в поле не видит — общая фраза у поля.
 */
function fieldErrors(detail: ValidationErrorItem[], draft: NoteDraft): NoteDraftErrors {
  const local = validateNoteDraft(draft)
  const errors: NoteDraftErrors = {}
  for (const item of detail) {
    const field = FIELDS.find((name) => item.loc[0] === 'body' && item.loc[1] === name)
    if (field && !errors[field]) {
      errors[field] = local[field] ?? SERVER_REJECTED
    }
  }
  return errors
}

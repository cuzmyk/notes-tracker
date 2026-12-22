import {
  hasErrors,
  type NoteDraft,
  type NoteDraftErrors,
  normalizeDraft,
  validateNoteDraft,
} from '../features/noteDraft'
import { POSITION_STEP, positionBetween, renumberedPositions } from '../features/position'
import notesData from './notes.json'
import type { components } from './schema'

// Пока бэка нет, notesApi играет роль сервера: выдаёт id, даты и позиции,
// проверяет данные по контракту и хранит записки в localStorage.
// В уроке 12 тела функций заменят HTTP-запросы, сигнатуры останутся.

/** Записка — тип из схемы API (docs/openapi.json → npm run gen:api), руками не описывается. */
export type Note = components['schemas']['Note']

const STORAGE_KEY = 'notes-tracker:notes'
const seedNotes: Note[] = notesData

export class NoteNotFoundError extends Error {
  constructor() {
    super('Note not found')
    this.name = 'NoteNotFoundError'
  }
}

export class NoteValidationError extends Error {
  readonly errors: NoteDraftErrors

  constructor(errors: NoteDraftErrors) {
    super('Validation failed')
    this.name = 'NoteValidationError'
    this.errors = errors
  }
}

export interface MoveTarget {
  /** Новый сосед сверху в полном списке; null — начало доски. */
  prevId: string | null
  /** Новый сосед снизу в полном списке; null — конец доски. */
  nextId: string | null
}

export async function listNotes(): Promise<Note[]> {
  return sorted(readNotes()).map(cloneNote)
}

export async function createNote(input: NoteDraft): Promise<Note> {
  const draft = checkedDraft(input)
  const notes = sorted(readNotes())
  const timestamp = new Date().toISOString()
  const note: Note = {
    id: crypto.randomUUID(),
    ...draft,
    position: positionBetween(null, notes[0]?.position ?? null) ?? POSITION_STEP,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  writeNotes([note, ...notes])
  return cloneNote(note)
}

export async function updateNote(id: string, patch: Partial<NoteDraft>): Promise<Note> {
  const notes = readNotes()
  const index = notes.findIndex((note) => note.id === id)
  if (index === -1) {
    throw new NoteNotFoundError()
  }
  const current = notes[index]
  const draft = checkedDraft({
    title: patch.title ?? current.title,
    body: patch.body ?? current.body,
    tags: patch.tags ?? current.tags,
  })
  const updated: Note = { ...current, ...draft, updatedAt: new Date().toISOString() }
  notes[index] = updated
  writeNotes(notes)
  return cloneNote(updated)
}

export async function deleteNote(id: string): Promise<void> {
  const notes = readNotes()
  const remaining = notes.filter((note) => note.id !== id)
  if (remaining.length === notes.length) {
    throw new NoteNotFoundError()
  }
  writeNotes(remaining)
}

export async function moveNote(id: string, target: MoveTarget): Promise<Note> {
  const notes = sorted(readNotes())
  const moving = notes.find((note) => note.id === id)
  if (!moving) {
    throw new NoteNotFoundError()
  }
  const others = notes.filter((note) => note.id !== id)
  const prev = target.prevId === null ? null : others.find((note) => note.id === target.prevId)
  const next = target.nextId === null ? null : others.find((note) => note.id === target.nextId)
  if (prev === undefined || next === undefined) {
    throw new NoteNotFoundError()
  }

  const position = positionBetween(prev?.position ?? null, next?.position ?? null)
  let result: Note[]
  if (position !== null) {
    result = notes.map((note) => (note.id === id ? { ...note, position } : note))
  } else {
    // Зазор исчерпан: перенумеровать всё в новом порядке.
    const insertAt = prev ? others.indexOf(prev) + 1 : 0
    const ordered = [...others.slice(0, insertAt), moving, ...others.slice(insertAt)]
    const positions = renumberedPositions(ordered.length)
    result = ordered.map((note, index) => ({ ...note, position: positions[index] }))
  }
  writeNotes(result)
  return cloneNote(result.find((note) => note.id === id) as Note)
}

function checkedDraft(input: NoteDraft): NoteDraft {
  const draft = normalizeDraft(input)
  const errors = validateNoteDraft(draft)
  if (hasErrors(errors)) {
    throw new NoteValidationError(errors)
  }
  return draft
}

function readNotes(): Note[] {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw !== null) {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(isNote)) {
        return parsed
      }
    } catch {
      // Повреждённый JSON — ниже хранилище заполнится заново.
    }
  }
  const seeded = seedNotes.map(cloneNote)
  writeNotes(seeded)
  return seeded
}

function writeNotes(notes: Note[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
}

function sorted(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => a.position - b.position)
}

function cloneNote(note: Note): Note {
  return { ...note, tags: [...note.tags] }
}

function isNote(value: unknown): value is Note {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const note = value as Record<string, unknown>
  return (
    typeof note.id === 'string' &&
    typeof note.title === 'string' &&
    typeof note.body === 'string' &&
    Array.isArray(note.tags) &&
    note.tags.every((tag) => typeof tag === 'string') &&
    typeof note.position === 'number' &&
    Number.isFinite(note.position) &&
    typeof note.createdAt === 'string' &&
    typeof note.updatedAt === 'string'
  )
}

import type { Note } from '../api/notesApi'

let counter = 0

/** Записка для тестов: всё, что не передано, заполняется валидными значениями. */
export function makeNote(overrides: Partial<Note> = {}): Note {
  counter += 1
  const suffix = String(counter).padStart(12, '0')
  return {
    id: `00000000-0000-4000-8000-${suffix}`,
    title: `Записка ${counter}`,
    body: '',
    tags: [],
    status: 'todo',
    position: counter * 1024,
    createdAt: '2026-10-25T09:00:00Z',
    updatedAt: '2026-10-25T09:00:00Z',
    ...overrides,
  }
}

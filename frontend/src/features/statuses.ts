import type { Note } from '../api/notesApi'

/** Статус записки — значение из схемы API (docs/contract.md, раздел «Статусы»). */
export type NoteStatus = Note['status']

/**
 * Колонки доски слева направо. Единственное место с названиями и порядком
 * колонок на фронте; список значений на бэке — NoteStatus в
 * backend/app/schemas/notes.py (docs/adr/0005).
 */
export const STATUSES: readonly { value: NoteStatus; label: string }[] = [
  { value: 'todo', label: 'К работе' },
  { value: 'in_progress', label: 'В работе' },
  { value: 'review', label: 'На проверке' },
  { value: 'done', label: 'Готово' },
]

/** Колонка новой записки, созданной кнопкой «Новая записка». */
export const DEFAULT_STATUS: NoteStatus = 'todo'

export function statusLabel(status: NoteStatus): string {
  return STATUSES.find((item) => item.value === status)?.label ?? status
}

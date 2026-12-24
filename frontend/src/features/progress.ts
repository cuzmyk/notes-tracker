import type { Note } from '../api/notesApi'

export interface TagProgress {
  tag: string
  /** Записок с тегом в «Готово». */
  done: number
  /** Всех записок с тегом. */
  total: number
}

/** Прогресс по тегам (docs/spec.md, «Прогресс по тегам»): порядок — как в tags. */
export function tagProgress(notes: readonly Note[], tags: readonly string[]): TagProgress[] {
  return tags.map((tag) => {
    const tagged = notes.filter((note) => note.tags.includes(tag))
    return { tag, done: tagged.filter((note) => note.status === 'done').length, total: tagged.length }
  })
}

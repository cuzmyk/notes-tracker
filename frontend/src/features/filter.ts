import type { Note } from '../api/notesApi'

// Правила — docs/contract.md, раздел «Фильтр по тегам».

/** Все теги записок без повторов, по алфавиту (сравнение по кодам символов). */
export function collectTags(notes: readonly Note[]): string[] {
  return [...new Set(notes.flatMap((note) => note.tags))].sort()
}

/** «Любой из выбранных»: записка видна, если у неё есть хотя бы один выбранный тег. */
export function filterNotes(notes: readonly Note[], selectedTags: readonly string[]): Note[] {
  if (selectedTags.length === 0) {
    return [...notes]
  }
  const selected = new Set(selectedTags)
  return notes.filter((note) => note.tags.some((tag) => selected.has(tag)))
}

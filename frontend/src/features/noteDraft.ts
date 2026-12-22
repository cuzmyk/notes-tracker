import type { Note } from '../api/notesApi'
import { BODY_MAX_LENGTH, TAG_MAX_LENGTH, TAGS_MAX_COUNT, TITLE_MAX_LENGTH } from './limits'

/** То, что клиент задаёт сам: остальные поля выдаёт сервер (docs/contract.md). */
export interface NoteDraft {
  title: string
  body: string
  tags: string[]
}

export interface NoteDraftErrors {
  title?: string
  body?: string
  tags?: string
}

export const emptyDraft: NoteDraft = { title: '', body: '', tags: [] }

export function draftFromNote(note: Note): NoteDraft {
  return { title: note.title, body: note.body, tags: [...note.tags] }
}

/** Длина в символах Unicode, а не в единицах UTF-16. */
export function charLength(value: string): number {
  return [...value].length
}

export function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase()
}

/** Добавляет теги из ввода «через запятую»: нормализует, пустые отбрасывает, дубли не добавляет. */
export function addTags(tags: readonly string[], input: string): string[] {
  const result = [...tags]
  for (const part of input.split(',')) {
    const tag = normalizeTag(part)
    if (tag && !result.includes(tag)) {
      result.push(tag)
    }
  }
  return result
}

/** Черновик в том виде, в каком его сохранит сервер: обрезанный заголовок, нормализованные теги. */
export function normalizeDraft(draft: NoteDraft): NoteDraft {
  return { title: draft.title.trim(), body: draft.body, tags: addTags([], draft.tags.join(',')) }
}

export function isDraftChanged(draft: NoteDraft, original: NoteDraft): boolean {
  return (
    draft.title !== original.title ||
    draft.body !== original.body ||
    draft.tags.length !== original.tags.length ||
    draft.tags.some((tag, index) => tag !== original.tags[index])
  )
}

/** Проверка по правилам контракта. Пустой объект — ошибок нет. */
export function validateNoteDraft(draft: NoteDraft): NoteDraftErrors {
  const errors: NoteDraftErrors = {}
  const title = draft.title.trim()
  if (title === '') {
    errors.title = 'Введите заголовок'
  } else if (charLength(title) > TITLE_MAX_LENGTH) {
    errors.title = `Заголовок — не длиннее ${TITLE_MAX_LENGTH} символов`
  }

  if (charLength(draft.body) > BODY_MAX_LENGTH) {
    errors.body = `Текст — не длиннее ${BODY_MAX_LENGTH} символов`
  }

  const tags = normalizeDraft(draft).tags
  const longTag = tags.find((tag) => charLength(tag) > TAG_MAX_LENGTH)
  if (tags.length > TAGS_MAX_COUNT) {
    errors.tags = `Не больше ${TAGS_MAX_COUNT} тегов`
  } else if (longTag) {
    errors.tags = `Тег «${longTag}» длиннее ${TAG_MAX_LENGTH} символов`
  }
  return errors
}

export function hasErrors(errors: NoteDraftErrors): boolean {
  return Object.keys(errors).length > 0
}

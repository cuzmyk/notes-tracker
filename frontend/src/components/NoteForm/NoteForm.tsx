import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import {
  addTags,
  hasErrors,
  type NoteDraft,
  type NoteDraftErrors,
  validateNoteDraft,
} from '../../features/noteDraft'
import styles from './NoteForm.module.css'

export interface NoteFormProps {
  draft: NoteDraft
  onChange: (draft: NoteDraft) => void
  onSubmit: (draft: NoteDraft) => void
  onCancel: () => void
  /** Ошибка сохранения от notesApi; показывается над кнопками. */
  submitError?: string | null
  /** Ошибки сервера (422) по полям; показываются у полей до следующей правки. */
  fieldErrors?: NoteDraftErrors
}

type Field = keyof NoteDraftErrors

export function NoteForm({
  draft,
  onChange,
  onSubmit,
  onCancel,
  submitError,
  fieldErrors,
}: NoteFormProps) {
  const ids = { title: useId(), body: useId(), tags: useId(), tagsHint: useId() }
  const [tagInput, setTagInput] = useState('')
  const [touched, setTouched] = useState<Record<Field, boolean>>({
    title: false,
    body: false,
    tags: false,
  })
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const tagsRef = useRef<HTMLInputElement>(null)

  const errors = validateNoteDraft(draft)
  const shownError = (field: Field) =>
    (touched[field] || submitAttempted ? errors[field] : undefined) ?? fieldErrors?.[field]

  // Пришли ошибки сервера — фокус на первое поле с ошибкой, как при проверке на фронте.
  useEffect(() => {
    if (!fieldErrors) return
    const refs = { title: titleRef, body: bodyRef, tags: tagsRef }
    const firstInvalid = (['title', 'body', 'tags'] as const).find((field) => fieldErrors[field])
    if (firstInvalid) refs[firstInvalid].current?.focus()
  }, [fieldErrors])
  const markTouched = (field: Field) => setTouched((current) => ({ ...current, [field]: true }))

  const commitTagInput = (input: string) => {
    if (input.trim()) {
      onChange({ ...draft, tags: addTags(draft.tags, input) })
    }
    setTagInput('')
  }

  const handleTagInputChange = (raw: string) => {
    // Пробелы в начале тега всё равно обрезаются — не показываем их в поле.
    const value = raw.trimStart()
    if (!value.includes(',')) {
      setTagInput(value)
      return
    }
    const parts = value.split(',')
    const rest = parts.pop() ?? ''
    onChange({ ...draft, tags: addTags(draft.tags, parts.join(',')) })
    setTagInput(rest.trimStart())
  }

  const handleTagKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      commitTagInput(tagInput)
    }
  }

  const removeTag = (tag: string) => {
    onChange({ ...draft, tags: draft.tags.filter((current) => current !== tag) })
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setSubmitAttempted(true)
    const finalDraft = tagInput.trim() ? { ...draft, tags: addTags(draft.tags, tagInput) } : draft
    if (finalDraft !== draft) {
      onChange(finalDraft)
      setTagInput('')
    }
    const finalErrors = validateNoteDraft(finalDraft)
    if (hasErrors(finalErrors)) {
      const firstInvalid = (['title', 'body', 'tags'] as const).find((field) => finalErrors[field])
      const refs = { title: titleRef, body: bodyRef, tags: tagsRef }
      if (firstInvalid) refs[firstInvalid].current?.focus()
      return
    }
    onSubmit(finalDraft)
  }

  const errorId = (field: Field) => `${ids[field]}-error`
  const describedBy = (field: Field, ...extra: string[]) =>
    [...extra, shownError(field) ? errorId(field) : null].filter(Boolean).join(' ') || undefined

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.field}>
        <label htmlFor={ids.title}>Заголовок</label>
        <input
          ref={titleRef}
          id={ids.title}
          type="text"
          data-autofocus
          value={draft.title}
          aria-invalid={Boolean(shownError('title'))}
          aria-describedby={describedBy('title')}
          onChange={(event) => onChange({ ...draft, title: event.target.value })}
          onBlur={() => markTouched('title')}
        />
        {shownError('title') && (
          <p id={errorId('title')} className={styles.error}>
            {shownError('title')}
          </p>
        )}
      </div>

      <div className={styles.field}>
        <label htmlFor={ids.body}>Текст</label>
        <textarea
          ref={bodyRef}
          id={ids.body}
          rows={8}
          value={draft.body}
          aria-invalid={Boolean(shownError('body'))}
          aria-describedby={describedBy('body')}
          onChange={(event) => onChange({ ...draft, body: event.target.value })}
          onBlur={() => markTouched('body')}
        />
        {shownError('body') && (
          <p id={errorId('body')} className={styles.error}>
            {shownError('body')}
          </p>
        )}
      </div>

      <div className={styles.field}>
        <label htmlFor={ids.tags}>Теги</label>
        {draft.tags.length > 0 && (
          <ul className={styles.tags} aria-label="Выбранные теги">
            {draft.tags.map((tag) => (
              <li key={tag} className={styles.tag}>
                {tag}
                <button
                  type="button"
                  className={styles.removeTag}
                  aria-label={`Удалить тег «${tag}»`}
                  onClick={() => removeTag(tag)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          ref={tagsRef}
          id={ids.tags}
          type="text"
          value={tagInput}
          aria-invalid={Boolean(shownError('tags'))}
          aria-describedby={describedBy('tags', ids.tagsHint)}
          onChange={(event) => handleTagInputChange(event.target.value)}
          onKeyDown={handleTagKeyDown}
          onBlur={() => {
            commitTagInput(tagInput)
            markTouched('tags')
          }}
        />
        <p id={ids.tagsHint} className={styles.hint}>
          Через запятую или Enter
        </p>
        {shownError('tags') && (
          <p id={errorId('tags')} className={styles.error}>
            {shownError('tags')}
          </p>
        )}
      </div>

      {submitError && (
        <p role="alert" className={styles.error}>
          {submitError}
        </p>
      )}

      <div className={styles.actions}>
        <button type="submit" className="btn btn-primary">
          Сохранить
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </form>
  )
}

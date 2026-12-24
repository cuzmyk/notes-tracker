import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { type MoveTarget, type Note, NoteNotFoundError, NoteValidationError } from '../../api/notesApi'
import {
  useCreateNote,
  useDeleteNote,
  useMoveNote,
  useNotes,
  useTags,
  useUpdateNote,
} from '../../api/queries'
import { NoteBoard } from '../../components/NoteBoard'
import { NoteForm } from '../../components/NoteForm'
import { NoteView } from '../../components/NoteView'
import { ProgressPanel } from '../../components/ProgressPanel'
import { Sidebar } from '../../components/Sidebar'
import { TagFilter } from '../../components/TagFilter'
import { placeNote } from '../../features/columns'
import {
  draftFromNote,
  emptyDraft,
  isDraftChanged,
  type NoteDraft,
  type NoteDraftErrors,
} from '../../features/noteDraft'
import { tagProgress } from '../../features/progress'
import {
  closedSidebar,
  isFormMode,
  leavesForm,
  type SidebarAction,
  type SidebarMode,
  sidebarTransition,
} from '../../features/sidebar'
import { type NoteStatus, statusLabel } from '../../features/statuses'
import styles from './BoardPage.module.css'

const UNSAVED_QUESTION = 'Есть несохранённые изменения. Выйти без сохранения?'

export function BoardPage() {
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [mode, setMode] = useState<SidebarMode>(closedSidebar)
  const [draft, setDraft] = useState<NoteDraft>(emptyDraft)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<NoteDraftErrors | undefined>()
  const [actionError, setActionError] = useState<string | null>(null)
  // Элемент, который открыл сайдбар: на него возвращается фокус после закрытия.
  const openerRef = useRef<HTMLElement | null>(null)
  const newNoteButtonRef = useRef<HTMLButtonElement>(null)

  // Полный список — для сайдбара и перестановки; доска — с фильтром на сервере.
  // Без фильтра это один и тот же запрос.
  const allNotesQuery = useNotes()
  const tagsQuery = useTags()
  const tags = tagsQuery.data ?? []
  // Выбранный тег, которого больше нет ни у одной записки, не учитывается.
  const activeTags = tagsQuery.data ? selectedTags.filter((tag) => tags.includes(tag)) : selectedTags
  const boardQuery = useNotes(activeTags)
  const createMutation = useCreateNote()
  const updateMutation = useUpdateNote()
  const deleteMutation = useDeleteNote()
  const moveMutation = useMoveNote()

  // После закрытия сайдбара фокус возвращается туда, откуда его открыли.
  useEffect(() => {
    if (mode.kind !== 'closed' || !openerRef.current) return
    const opener = openerRef.current
    openerRef.current = null
    if (opener.isConnected) opener.focus()
    else newNoteButtonRef.current?.focus()
  }, [mode])

  const isSidebarOpen = mode.kind !== 'closed'
  const onEscape = useEffectEvent(() => request({ type: 'close' }))
  useEffect(() => {
    if (!isSidebarOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onEscape()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSidebarOpen])

  if (allNotesQuery.isPending) {
    return (
      <p role="status" className={styles.status}>
        Загрузка записок…
      </p>
    )
  }

  if (allNotesQuery.isError) {
    return (
      <p role="alert" className={styles.status}>
        Не удалось загрузить записки
      </p>
    )
  }

  // Производные данные: вычисляются при каждой отрисовке, в state не хранятся.
  const notes = allNotesQuery.data
  const visibleNotes = boardQuery.data ?? []
  const hasActiveFilter = activeTags.length > 0
  const findNote = (id: string) => notes.find((note) => note.id === id)
  const editedNote = mode.kind === 'edit' ? findNote(mode.noteId) : undefined
  const originalDraft = editedNote ? draftFromNote(editedNote) : emptyDraft
  const isDirty = isFormMode(mode) && isDraftChanged(draft, originalDraft)

  function go(action: SidebarAction) {
    const next = sidebarTransition(mode, action)
    if (next === mode) return
    if (mode.kind === 'closed') {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    }
    if (next.kind === 'create') setDraft(emptyDraft)
    if (next.kind === 'edit') {
      const note = findNote(next.noteId)
      if (note) setDraft(draftFromNote(note))
    }
    setSaveError(null)
    setFieldErrors(undefined)
    setMode(next)
  }

  /** Переход по действию пользователя: уход из формы с изменениями — только после вопроса. */
  function request(action: SidebarAction) {
    if (isDirty && leavesForm(mode, action) && !window.confirm(UNSAVED_QUESTION)) return
    go(action)
  }

  function changeDraft(next: NoteDraft) {
    setDraft(next)
    setFieldErrors(undefined)
  }

  async function handleSubmit(finalDraft: NoteDraft) {
    setSaveError(null)
    setFieldErrors(undefined)
    try {
      const saved =
        mode.kind === 'edit'
          ? await updateMutation.mutateAsync({ id: mode.noteId, draft: finalDraft })
          : await createMutation.mutateAsync({
              draft: finalDraft,
              status: mode.kind === 'create' ? mode.status : undefined,
            })
      go({ type: 'saved', noteId: saved.id })
    } catch (error) {
      if (error instanceof NoteValidationError) {
        setFieldErrors(error.errors)
      } else if (error instanceof NoteNotFoundError) {
        setSaveError('Записка уже удалена')
      } else {
        setSaveError('Не удалось сохранить записку')
      }
    }
  }

  async function handleDelete(note: Note) {
    if (!window.confirm(`Удалить записку „${note.title}“?`)) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync(note.id)
      go({ type: 'deleted' })
    } catch (error) {
      // Записку уже удалили (например, в другой вкладке) — результат тот же.
      if (error instanceof NoteNotFoundError) go({ type: 'deleted' })
      else setActionError('Не удалось удалить записку')
    }
  }

  function handleMove(
    noteId: string,
    target: MoveTarget,
    reordered: Note[],
    failure = 'Не удалось сохранить порядок',
  ) {
    setActionError(null)
    moveMutation.mutate({ id: noteId, target, reordered }, { onError: () => setActionError(failure) })
  }

  /** Выбор в панели: записка встаёт первой в новой колонке (docs/adr/0005). */
  function handleStatusChange(note: Note, status: NoteStatus) {
    if (note.status === status) return
    // Соседи — из полного списка, а не из отфильтрованного.
    const { target, reordered } = placeNote(notes, note.id, status, 0)
    handleMove(note.id, target, reordered, 'Не удалось сменить статус')
  }

  const toggleTag = (tag: string) => {
    setSelectedTags((current) =>
      current.includes(tag) ? current.filter((selected) => selected !== tag) : [...current, tag],
    )
  }
  const resetFilter = () => setSelectedTags([])

  let sidebar = null
  if (mode.kind === 'view') {
    const note = findNote(mode.noteId)
    if (note) {
      sidebar = (
        <Sidebar heading={note.title} focusKey={`view:${note.id}`} onClose={() => request({ type: 'close' })}>
          <NoteView
            note={note}
            onEdit={() => request({ type: 'edit' })}
            onDelete={() => handleDelete(note)}
            onStatusChange={(status) => handleStatusChange(note, status)}
          />
        </Sidebar>
      )
    }
  } else if (isFormMode(mode)) {
    const focusKey = mode.kind === 'edit' ? `edit:${mode.noteId}` : `create:${mode.status}`
    sidebar = (
      <Sidebar
        heading={mode.kind === 'edit' ? 'Редактирование' : 'Новая записка'}
        focusKey={focusKey}
        onClose={() => request({ type: 'close' })}
      >
        {mode.kind === 'create' && (
          <p className={styles.column}>Колонка: {statusLabel(mode.status)}</p>
        )}
        <NoteForm
          key={focusKey}
          draft={draft}
          onChange={changeDraft}
          onSubmit={handleSubmit}
          onCancel={() => request({ type: 'cancel' })}
          submitError={saveError}
          fieldErrors={fieldErrors}
        />
      </Sidebar>
    )
  }

  return (
    <section aria-label="Доска записок">
      <div className={styles.toolbar}>
        <div className={styles.filters}>
          <TagFilter
            tags={tags}
            selectedTags={activeTags}
            onToggle={toggleTag}
            onReset={resetFilter}
          />
        </div>
        <button
          ref={newNoteButtonRef}
          type="button"
          className={`btn btn-primary ${styles.newNote}`}
          onClick={() => request({ type: 'create' })}
        >
          Новая записка
          {/* Плюс — только для глаз: имя кнопки остаётся «Новая записка» (docs/spec.md). */}
          <span className={styles.plus} aria-hidden="true">
            +
          </span>
        </button>
      </div>
      {hasActiveFilter && visibleNotes.length > 0 && (
        <p className={styles.hint}>Сбросьте фильтр, чтобы менять порядок</p>
      )}
      {actionError && (
        <p role="alert" className={styles.error}>
          {actionError}
        </p>
      )}
      <div className={styles.layout}>
        <div className={styles.board}>
          {boardQuery.isError ? (
            <p role="alert" className={styles.error}>
              Не удалось загрузить записки
            </p>
          ) : (
            <NoteBoard
              notes={visibleNotes}
              hasActiveFilter={hasActiveFilter}
              onResetFilter={resetFilter}
              onOpenNote={(noteId) => request({ type: 'open', noteId })}
              canReorder={!hasActiveFilter}
              onMoveNote={(noteId, target, reordered) => handleMove(noteId, target, reordered)}
              onAddNote={(status) => request({ type: 'create', status })}
            />
          )}
        </div>
        {/* Фильтр на прогресс не влияет: считаются все записки (docs/spec.md). */}
        <ProgressPanel items={tagProgress(notes, tags)} />
      </div>
      {sidebar}
    </section>
  )
}

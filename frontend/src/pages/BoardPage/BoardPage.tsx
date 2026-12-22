import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  createNote,
  deleteNote,
  listNotes,
  type MoveTarget,
  moveNote,
  updateNote,
} from '../../api/notesApi'
import type { Note } from '../../api/notesApi'
import { NoteBoard } from '../../components/NoteBoard'
import { NoteForm } from '../../components/NoteForm'
import { NoteView } from '../../components/NoteView'
import { Sidebar } from '../../components/Sidebar'
import { TagFilter } from '../../components/TagFilter'
import { collectTags, filterNotes } from '../../features/filter'
import { draftFromNote, emptyDraft, isDraftChanged, type NoteDraft } from '../../features/noteDraft'
import {
  closedSidebar,
  isFormMode,
  leavesForm,
  type SidebarAction,
  type SidebarMode,
  sidebarTransition,
} from '../../features/sidebar'
import styles from './BoardPage.module.css'

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; notes: Note[] }

const UNSAVED_QUESTION = 'Есть несохранённые изменения. Выйти без сохранения?'

export function BoardPage() {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [mode, setMode] = useState<SidebarMode>(closedSidebar)
  const [draft, setDraft] = useState<NoteDraft>(emptyDraft)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  // Элемент, который открыл сайдбар: на него возвращается фокус после закрытия.
  const openerRef = useRef<HTMLElement | null>(null)
  const newNoteButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let cancelled = false
    listNotes().then(
      (notes) => {
        if (!cancelled) setLoadState({ status: 'ready', notes })
      },
      () => {
        if (!cancelled) setLoadState({ status: 'error' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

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

  if (loadState.status === 'loading') {
    return (
      <p role="status" className={styles.status}>
        Загрузка записок…
      </p>
    )
  }

  if (loadState.status === 'error') {
    return (
      <p role="alert" className={styles.status}>
        Не удалось загрузить записки
      </p>
    )
  }

  // Производные данные: вычисляются при каждой отрисовке, в state не хранятся.
  const notes = loadState.notes
  const tags = collectTags(notes)
  const visibleNotes = filterNotes(notes, selectedTags)
  const hasActiveFilter = selectedTags.length > 0
  const findNote = (id: string) => notes.find((note) => note.id === id)
  const editedNote = mode.kind === 'edit' ? findNote(mode.noteId) : undefined
  const originalDraft = editedNote ? draftFromNote(editedNote) : emptyDraft
  const isDirty = isFormMode(mode) && isDraftChanged(draft, originalDraft)

  async function reload() {
    setLoadState({ status: 'ready', notes: await listNotes() })
  }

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
    setMode(next)
  }

  /** Переход по действию пользователя: уход из формы с изменениями — только после вопроса. */
  function request(action: SidebarAction) {
    if (isDirty && leavesForm(mode, action) && !window.confirm(UNSAVED_QUESTION)) return
    go(action)
  }

  async function handleSubmit(finalDraft: NoteDraft) {
    setSaveError(null)
    try {
      const saved =
        mode.kind === 'edit' ? await updateNote(mode.noteId, finalDraft) : await createNote(finalDraft)
      await reload()
      go({ type: 'saved', noteId: saved.id })
    } catch {
      setSaveError('Не удалось сохранить записку')
    }
  }

  async function handleDelete(note: Note) {
    if (!window.confirm(`Удалить записку „${note.title}“?`)) return
    setActionError(null)
    try {
      await deleteNote(note.id)
      await reload()
      go({ type: 'deleted' })
    } catch {
      setActionError('Не удалось удалить записку')
    }
  }

  async function handleMove(noteId: string, target: MoveTarget, reordered: Note[]) {
    setActionError(null)
    setLoadState({ status: 'ready', notes: reordered })
    try {
      await moveNote(noteId, target)
    } catch {
      setActionError('Не удалось сохранить порядок')
    }
    await reload()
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
          />
        </Sidebar>
      )
    }
  } else if (isFormMode(mode)) {
    const focusKey = mode.kind === 'edit' ? `edit:${mode.noteId}` : 'create'
    sidebar = (
      <Sidebar
        heading={mode.kind === 'edit' ? 'Редактирование' : 'Новая записка'}
        focusKey={focusKey}
        onClose={() => request({ type: 'close' })}
      >
        <NoteForm
          key={focusKey}
          draft={draft}
          onChange={setDraft}
          onSubmit={handleSubmit}
          onCancel={() => request({ type: 'cancel' })}
          submitError={saveError}
        />
      </Sidebar>
    )
  }

  return (
    <section aria-label="Доска записок">
      <div className={styles.toolbar}>
        <button
          ref={newNoteButtonRef}
          type="button"
          className="btn btn-primary"
          onClick={() => request({ type: 'create' })}
        >
          Новая записка
        </button>
      </div>
      <TagFilter
        tags={tags}
        selectedTags={selectedTags}
        onToggle={toggleTag}
        onReset={resetFilter}
      />
      {hasActiveFilter && visibleNotes.length > 0 && (
        <p className={styles.hint}>Сбросьте фильтр, чтобы менять порядок</p>
      )}
      {actionError && (
        <p role="alert" className={styles.error}>
          {actionError}
        </p>
      )}
      <NoteBoard
        notes={visibleNotes}
        hasActiveFilter={hasActiveFilter}
        onResetFilter={resetFilter}
        onOpenNote={(noteId) => request({ type: 'open', noteId })}
        canReorder={!hasActiveFilter}
        onMoveNote={handleMove}
      />
      {sidebar}
    </section>
  )
}

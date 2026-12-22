import { useEffect, useState } from 'react'
import { listNotes } from '../../api/notesApi'
import type { Note } from '../../api/types'
import { NoteBoard } from '../../components/NoteBoard'
import { TagFilter } from '../../components/TagFilter'
import { collectTags, filterNotes } from '../../features/filter'
import styles from './BoardPage.module.css'

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; notes: Note[] }

export function BoardPage() {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [selectedTags, setSelectedTags] = useState<string[]>([])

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
  const tags = collectTags(loadState.notes)
  const visibleNotes = filterNotes(loadState.notes, selectedTags)

  const toggleTag = (tag: string) => {
    setSelectedTags((current) =>
      current.includes(tag) ? current.filter((selected) => selected !== tag) : [...current, tag],
    )
  }
  const resetFilter = () => setSelectedTags([])

  return (
    <section aria-label="Доска записок">
      <TagFilter
        tags={tags}
        selectedTags={selectedTags}
        onToggle={toggleTag}
        onReset={resetFilter}
      />
      <NoteBoard
        notes={visibleNotes}
        hasActiveFilter={selectedTags.length > 0}
        onResetFilter={resetFilter}
      />
    </section>
  )
}

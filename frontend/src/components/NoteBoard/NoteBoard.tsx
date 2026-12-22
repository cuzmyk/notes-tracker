import type { Note } from '../../api/types'
import { EmptyState } from '../EmptyState'
import { NoteCard } from '../NoteCard'
import styles from './NoteBoard.module.css'

export interface NoteBoardProps {
  notes: Note[]
  hasActiveFilter: boolean
  onResetFilter: () => void
}

export function NoteBoard({ notes, hasActiveFilter, onResetFilter }: NoteBoardProps) {
  if (notes.length === 0) {
    return hasActiveFilter ? (
      <EmptyState
        message="По выбранным тегам ничего нет"
        action={{ label: 'Сбросить фильтр', onClick: onResetFilter }}
      />
    ) : (
      <EmptyState message="Записок пока нет" />
    )
  }

  return (
    <ul className={styles.grid} aria-label="Записки">
      {notes.map((note) => (
        <li key={note.id} className={styles.item}>
          <NoteCard note={note} />
        </li>
      ))}
    </ul>
  )
}

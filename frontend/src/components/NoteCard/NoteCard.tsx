import { type ReactNode, useId } from 'react'
import type { Note } from '../../api/notesApi'
import { formatDate } from '../../features/formatDate'
import { tagColor } from '../../features/tagColor'
import styles from './NoteCard.module.css'

export interface NoteCardProps {
  note: Note
  /** Открыть записку: клик по карточке или Enter на её заголовке. */
  onOpen?: () => void
  /** Ручка перетаскивания; её создаёт доска. */
  handle?: ReactNode
}

export function NoteCard({ note, onOpen, handle }: NoteCardProps) {
  const titleId = useId()

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <div className={styles.header}>
        {/* h3: над карточками — заголовки колонок (h2). */}
        <h3 id={titleId} className={styles.title}>
          {onOpen ? (
            <button type="button" className={styles.open} onClick={onOpen}>
              {note.title}
            </button>
          ) : (
            note.title
          )}
        </h3>
        {handle}
      </div>
      {note.body && <p className={styles.body}>{note.body}</p>}
      {note.tags.length > 0 && (
        <ul className={styles.tags} aria-label="Теги">
          {note.tags.map((tag) => (
            <li key={tag} className={styles.tag} data-color={tagColor(tag)}>
              {tag}
            </li>
          ))}
        </ul>
      )}
      <time className={styles.date} dateTime={note.updatedAt}>
        {formatDate(note.updatedAt)}
      </time>
    </article>
  )
}

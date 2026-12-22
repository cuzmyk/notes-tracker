import { useId } from 'react'
import type { Note } from '../../api/types'
import { formatDate } from '../../features/formatDate'
import styles from './NoteCard.module.css'

export interface NoteCardProps {
  note: Note
}

export function NoteCard({ note }: NoteCardProps) {
  const titleId = useId()

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.title}>
        {note.title}
      </h2>
      {note.body && <p className={styles.body}>{note.body}</p>}
      {note.tags.length > 0 && (
        <ul className={styles.tags} aria-label="Теги">
          {note.tags.map((tag) => (
            <li key={tag} className={styles.tag}>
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

import type { Note } from '../../api/notesApi'
import { formatDate } from '../../features/formatDate'
import styles from './NoteView.module.css'

export interface NoteViewProps {
  note: Note
  onEdit: () => void
  onDelete: () => void
}

export function NoteView({ note, onEdit, onDelete }: NoteViewProps) {
  return (
    <div className={styles.view}>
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
      <dl className={styles.dates}>
        <div>
          <dt>Создано</dt>
          <dd>
            <time dateTime={note.createdAt}>{formatDate(note.createdAt)}</time>
          </dd>
        </div>
        <div>
          <dt>Изменено</dt>
          <dd>
            <time dateTime={note.updatedAt}>{formatDate(note.updatedAt)}</time>
          </dd>
        </div>
      </dl>
      <div className={styles.actions}>
        <button type="button" className="btn btn-primary" onClick={onEdit}>
          Редактировать
        </button>
        <button type="button" className="btn btn-danger" onClick={onDelete}>
          Удалить
        </button>
      </div>
    </div>
  )
}

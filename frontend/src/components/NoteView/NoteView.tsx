import { useId } from 'react'
import type { Note } from '../../api/notesApi'
import { formatDate } from '../../features/formatDate'
import { type NoteStatus, STATUSES } from '../../features/statuses'
import { tagColor } from '../../features/tagColor'
import styles from './NoteView.module.css'

export interface NoteViewProps {
  note: Note
  onEdit: () => void
  onDelete: () => void
  /** Выбор в списке «Статус» — сразу переводит записку (docs/spec.md, «Боковая панель»). */
  onStatusChange: (status: NoteStatus) => void
}

export function NoteView({ note, onEdit, onDelete, onStatusChange }: NoteViewProps) {
  const statusId = useId()
  return (
    <div className={styles.view}>
      <div className={styles.status}>
        <label htmlFor={statusId}>Статус</label>
        <select
          id={statusId}
          className={styles.select}
          value={note.status}
          onChange={(event) => onStatusChange(event.target.value as NoteStatus)}
        >
          {STATUSES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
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

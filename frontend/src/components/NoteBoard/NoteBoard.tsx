import { DragDropProvider, type DragEndEvent, type DragOverEvent, useDroppable } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { useId, useState } from 'react'
import type { MoveTarget, Note } from '../../api/notesApi'
import { type DropOver, dropSlot, groupByStatus, locate, placeNote, type Slot } from '../../features/columns'
import { type NoteStatus, STATUSES } from '../../features/statuses'
import { EmptyState } from '../EmptyState'
import { NoteCard } from '../NoteCard'
import styles from './NoteBoard.module.css'

export interface NoteBoardProps {
  notes: Note[]
  hasActiveFilter: boolean
  onResetFilter: () => void
  onOpenNote?: (noteId: string) => void
  /** Можно ли перетаскивать карточки (docs/adr/0002: нельзя при активном фильтре). */
  canReorder?: boolean
  /** Карточку отпустили на новом месте: колонка и соседи в ней, список в новом порядке. */
  onMoveNote?: (noteId: string, target: MoveTarget, reordered: Note[]) => void
  /** «+ Добавить» в колонке: создать записку с этим статусом. */
  onAddNote?: (status: NoteStatus) => void
}

/** Куда сейчас перетащена карточка; действует, пока список записок тот же. */
interface DragPreview extends Slot {
  id: string
  base: readonly Note[]
}

const CARD = 'note'
const COLUMN_PREFIX = 'column:'
// CollisionPriority.Normal из @dnd-kit/abstract. Приоритет колонки заменяет приоритет
// детектора, у карточек он свой: указатель над карточкой — High, карточка задета краем —
// Normal. При равном приоритете указатель побеждает край. Итог: карточка под указателем
// важнее колонки, а колонка под указателем важнее карточек, задетых краем, — и своей:
// иначе карточка, уже показанная в соседней колонке, не отпускает указатель дальше.
const COLUMN_COLLISION_PRIORITY = 2

export function NoteBoard({
  notes,
  hasActiveFilter,
  onResetFilter,
  onOpenNote,
  canReorder = false,
  onMoveNote,
  onAddNote,
}: NoteBoardProps) {
  const [preview, setPreview] = useState<DragPreview | null>(null)

  if (notes.length === 0 && hasActiveFilter) {
    return (
      <EmptyState
        message="По выбранным тегам ничего нет"
        action={{ label: 'Сбросить фильтр', onClick: onResetFilter }}
      />
    )
  }

  // Пока карточку тащат, доска показывает её на новом месте. Свежий список с сервера
  // предпросмотр отменяет: он мог устареть (записку удалили в другой вкладке).
  const active = preview?.base === notes ? preview : null
  const columns = groupByStatus(
    active ? placeNote(notes, active.id, active.status, active.index).reordered : notes,
  )

  // Карточки между колонками и внутри них переставляет сама доска, через состояние.
  // Если позволить dnd-kit перенести DOM-узел в другую колонку, React потом не может
  // убрать его из старой (removeChild) и доска падает. event.preventDefault() в
  // dragover — штатный способ выключить перестановку DOM у OptimisticSortingPlugin.
  const handleDragOver = (event: DragOverEvent) => {
    const { source, target, position, shape } = event.operation
    if (!isSortable(source) || !target) return
    event.preventDefault()
    const id = String(source.id)
    let over: DropOver
    if (isSortable(target)) {
      const pointer = shape?.current.center ?? position.current
      const below = target.shape ? pointer.y > target.shape.center.y : false
      over = { status: target.group as NoteStatus, overId: String(target.id), below }
    } else {
      const columnId = String(target.id)
      if (!columnId.startsWith(COLUMN_PREFIX)) return
      over = { status: columnId.slice(COLUMN_PREFIX.length) as NoteStatus, overId: null, below: false }
    }
    const slot = dropSlot(columns, id, over)
    if (slot) setPreview({ id, ...slot, base: notes })
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setPreview(null)
    if (event.canceled || !active) return
    const start = locate(groupByStatus(notes), active.id)
    if (start?.status === active.status && start.index === active.index) return
    const { target, reordered } = placeNote(notes, active.id, active.status, active.index)
    onMoveNote?.(active.id, target, reordered)
  }

  return (
    <>
      {notes.length === 0 && <p className={styles.notice}>Записок пока нет</p>}
      <DragDropProvider onDragOver={handleDragOver} onDragEnd={handleDragEnd}>
        <ul className={styles.board} aria-label="Записки">
          {STATUSES.map(({ value, label }) => (
            <Column
              key={value}
              status={value}
              label={label}
              notes={columns[value]}
              canReorder={canReorder}
              onOpenNote={onOpenNote}
              onAddNote={onAddNote}
            />
          ))}
        </ul>
      </DragDropProvider>
    </>
  )
}

interface ColumnProps {
  status: NoteStatus
  label: string
  notes: Note[]
  canReorder: boolean
  onOpenNote?: (noteId: string) => void
  onAddNote?: (status: NoteStatus) => void
}

function Column({ status, label, notes, canReorder, onOpenNote, onAddNote }: ColumnProps) {
  const headingId = useId()
  const { ref, isDropTarget } = useDroppable({
    id: `${COLUMN_PREFIX}${status}`,
    accept: CARD,
    collisionPriority: COLUMN_COLLISION_PRIORITY,
    disabled: !canReorder,
  })

  return (
    <li className={styles.column} data-status={status}>
      <section ref={ref} className={styles.section} aria-labelledby={headingId} data-drop-target={isDropTarget || undefined}>
        <div className={styles.columnHeader}>
          <h2 id={headingId} className={styles.columnTitle}>
            {label}
          </h2>
          <span className={styles.count} aria-hidden="true">
            {notes.length}
          </span>
        </div>
        {notes.length > 0 ? (
          <ul className={styles.cards} aria-labelledby={headingId}>
            {notes.map((note, index) => {
              const onOpen = onOpenNote ? () => onOpenNote(note.id) : undefined
              // Выключенный useSortable всё равно превращает <li> в «кнопку» (role, tabindex,
              // aria-disabled) и не снимает атрибуты потом, поэтому без перестановки — обычный <li>.
              return canReorder ? (
                <SortableNote key={note.id} note={note} index={index} status={status} onOpen={onOpen} />
              ) : (
                <li key={note.id} className={styles.item}>
                  <NoteCard note={note} onOpen={onOpen} />
                </li>
              )
            })}
          </ul>
        ) : (
          <p className={styles.empty}>Пусто</p>
        )}
        {onAddNote && (
          <button
            type="button"
            className={styles.add}
            aria-label={`Добавить записку в «${label}»`}
            onClick={() => onAddNote(status)}
          >
            + Добавить
          </button>
        )}
      </section>
    </li>
  )
}

interface SortableNoteProps {
  note: Note
  index: number
  status: NoteStatus
  onOpen?: () => void
}

function SortableNote({ note, index, status, onOpen }: SortableNoteProps) {
  const { ref, handleRef, isDragging } = useSortable({
    id: note.id,
    index,
    group: status,
    type: CARD,
    accept: CARD,
  })

  const handle = (
    <button
      ref={handleRef}
      type="button"
      className={styles.handle}
      aria-label={`Переместить «${note.title}»`}
    >
      <span aria-hidden="true">⠿</span>
    </button>
  )

  return (
    <li ref={ref} className={styles.item} data-dragging={isDragging || undefined}>
      <NoteCard note={note} onOpen={onOpen} handle={handle} />
    </li>
  )
}

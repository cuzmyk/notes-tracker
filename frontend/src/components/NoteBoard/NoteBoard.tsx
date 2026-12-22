import { DragDropProvider, type DragEndEvent } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import type { MoveTarget } from '../../api/notesApi'
import type { Note } from '../../api/types'
import { moveItem, neighborsAt } from '../../features/reorder'
import { EmptyState } from '../EmptyState'
import { NoteCard } from '../NoteCard'
import styles from './NoteBoard.module.css'

export interface NoteBoardProps {
  notes: Note[]
  hasActiveFilter: boolean
  onResetFilter: () => void
  onOpenNote?: (noteId: string) => void
  /** Можно ли переставлять карточки (docs/adr/0002: нельзя при активном фильтре). */
  canReorder?: boolean
  /** Карточку отпустили на новом месте: новые соседи и список в новом порядке. */
  onMoveNote?: (noteId: string, target: MoveTarget, reordered: Note[]) => void
}

export function NoteBoard({
  notes,
  hasActiveFilter,
  onResetFilter,
  onOpenNote,
  canReorder = false,
  onMoveNote,
}: NoteBoardProps) {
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

  const handleDragEnd = (event: DragEndEvent) => {
    const { source } = event.operation
    if (event.canceled || !isSortable(source)) return
    const { initialIndex, index } = source
    if (initialIndex === index) return
    const reordered = moveItem(notes, initialIndex, index)
    onMoveNote?.(reordered[index].id, neighborsAt(reordered, index), reordered)
  }

  return (
    <DragDropProvider onDragEnd={handleDragEnd}>
      <ul className={styles.grid} aria-label="Записки">
        {notes.map((note, index) => (
          <SortableNote
            key={note.id}
            note={note}
            index={index}
            canReorder={canReorder}
            onOpen={onOpenNote ? () => onOpenNote(note.id) : undefined}
          />
        ))}
      </ul>
    </DragDropProvider>
  )
}

interface SortableNoteProps {
  note: Note
  index: number
  canReorder: boolean
  onOpen?: () => void
}

function SortableNote({ note, index, canReorder, onOpen }: SortableNoteProps) {
  const { ref, handleRef, isDragging } = useSortable({
    id: note.id,
    index,
    disabled: !canReorder,
  })

  const handle = canReorder ? (
    <button
      ref={handleRef}
      type="button"
      className={styles.handle}
      aria-label={`Переместить «${note.title}»`}
    >
      <span aria-hidden="true">⠿</span>
    </button>
  ) : null

  return (
    <li ref={ref} className={styles.item} data-dragging={isDragging || undefined}>
      <NoteCard note={note} onOpen={onOpen} handle={handle} />
    </li>
  )
}

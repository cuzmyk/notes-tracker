import type { MoveTarget, Note } from '../api/notesApi'
import { type NoteStatus, STATUSES } from './statuses'

export type Columns = Record<NoteStatus, Note[]>

/** Записки по колонкам; порядок внутри колонки — как во входном списке (по position). */
export function groupByStatus(notes: readonly Note[]): Columns {
  const columns = Object.fromEntries(STATUSES.map(({ value }) => [value, [] as Note[]])) as Columns
  for (const note of notes) columns[note.status].push(note)
  return columns
}

export interface Slot {
  status: NoteStatus
  /** Индекс среди остальных записок колонки — как в placeNote. */
  index: number
}

/** Где записка id стоит сейчас. */
export function locate(columns: Columns, id: string): Slot | null {
  for (const { value } of STATUSES) {
    const index = columns[value].findIndex((note) => note.id === id)
    if (index !== -1) return { status: value, index }
  }
  return null
}

export interface DropOver {
  /** Колонка под карточкой. */
  status: NoteStatus
  /** Карточка под указателем; null — пустое место колонки. */
  overId: string | null
  /** Указатель ниже середины карточки overId. */
  below: boolean
}

/**
 * Куда встанет перетаскиваемая записка id, если навести её на over; null — место
 * не меняется. В своей колонке карточка занимает место той, на которую наведена;
 * в чужой встаёт перед ней или после неё (по половине карточки). Пустое место чужой
 * колонки ставит её последней, своей — ничего не меняет: иначе карточка прыгала бы
 * в конец в каждом промежутке между соседями.
 */
export function dropSlot(columns: Columns, id: string, over: DropOver): Slot | null {
  const from = locate(columns, id)
  if (!from) return null
  const column = columns[over.status]
  let index: number
  if (over.overId === null) {
    if (from.status === over.status) return null
    index = column.length
  } else {
    const at = column.findIndex((note) => note.id === over.overId)
    if (at === -1 || over.overId === id) return null
    index = from.status === over.status ? at : at + (over.below ? 1 : 0)
  }
  if (from.status === over.status && from.index === index) return null
  return { status: over.status, index }
}

export interface Placement {
  /** Тело перемещения: колонка и соседи в ней (docs/contract.md, «Порядок карточек»). */
  target: MoveTarget
  /** Полный список после перемещения — для кэша до ответа сервера. */
  reordered: Note[]
}

/**
 * Записка id встаёт в колонку status на место index — индекс среди остальных
 * записок этой колонки. Соседи берутся только из целевой колонки; записки
 * других колонок соседями не бывают (docs/adr/0005).
 */
export function placeNote(
  notes: readonly Note[],
  id: string,
  status: NoteStatus,
  index: number,
): Placement {
  const note = notes.find((item) => item.id === id)
  if (!note) throw new Error(`Note ${id} is not on the board`)
  const others = notes.filter((item) => item.id !== id)
  const column = others.filter((item) => item.status === status)
  const prev = column[index - 1] ?? null
  const next = column[index] ?? null
  // В общем списке записка встаёт рядом с новым соседом — тогда раскладка по
  // колонкам сразу даёт новый порядок. Позицию считает сервер.
  const at = next ? others.indexOf(next) : prev ? others.indexOf(prev) + 1 : others.length
  const moved: Note = { ...note, status }
  return {
    target: { status, prevId: prev?.id ?? null, nextId: next?.id ?? null },
    reordered: [...others.slice(0, at), moved, ...others.slice(at)],
  }
}

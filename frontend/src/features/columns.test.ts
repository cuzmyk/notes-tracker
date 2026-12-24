import { describe, expect, it } from 'vitest'
import type { Note } from '../api/notesApi'
import { makeNote } from '../test/makeNote'
import { dropSlot, groupByStatus, locate, placeNote } from './columns'

const a = makeNote({ title: 'A', status: 'todo', position: 1024 })
const b = makeNote({ title: 'B', status: 'todo', position: 2048 })
const c = makeNote({ title: 'C', status: 'todo', position: 3072 })
const x = makeNote({ title: 'X', status: 'done', position: 1536 })
const y = makeNote({ title: 'Y', status: 'done', position: 4096 })
// Как с сервера: один список по position, статусы вперемешку.
const board = [a, x, b, c, y]

const titles = (notes: readonly Note[]) => notes.map((note) => note.title)
const columnTitles = (notes: readonly Note[]) => {
  const columns = groupByStatus(notes)
  return {
    todo: titles(columns.todo),
    in_progress: titles(columns.in_progress),
    review: titles(columns.review),
    done: titles(columns.done),
  }
}

describe('groupByStatus', () => {
  it('раскладывает записки по колонкам, сохраняя порядок списка', () => {
    expect(columnTitles(board)).toEqual({
      todo: ['A', 'B', 'C'],
      in_progress: [],
      review: [],
      done: ['X', 'Y'],
    })
  })

  it('пустая доска — четыре пустые колонки', () => {
    expect(columnTitles([])).toEqual({ todo: [], in_progress: [], review: [], done: [] })
  })
})

describe('placeNote: внутри колонки', () => {
  it('вниз: соседи — записки колонки вокруг нового места', () => {
    const { target, reordered } = placeNote(board, a.id, 'todo', 1)

    expect(target).toEqual({ status: 'todo', prevId: b.id, nextId: c.id })
    expect(columnTitles(reordered).todo).toEqual(['B', 'A', 'C'])
  })

  it('вверх в начало и вниз в конец: null на краю колонки', () => {
    expect(placeNote(board, c.id, 'todo', 0).target).toEqual({
      status: 'todo',
      prevId: null,
      nextId: a.id,
    })
    expect(placeNote(board, a.id, 'todo', 2).target).toEqual({
      status: 'todo',
      prevId: c.id,
      nextId: null,
    })
  })

  it('записки соседних колонок соседями не становятся', () => {
    // В общем списке за A идёт X из «Готово», но сосед A в колонке — B.
    expect(placeNote(board, b.id, 'todo', 0).target.nextId).toBe(a.id)
  })
})

describe('placeNote: в другую колонку', () => {
  it('в середину: новый статус и соседи из целевой колонки', () => {
    const { target, reordered } = placeNote(board, a.id, 'done', 1)

    expect(target).toEqual({ status: 'done', prevId: x.id, nextId: y.id })
    expect(columnTitles(reordered)).toEqual({
      todo: ['B', 'C'],
      in_progress: [],
      review: [],
      done: ['X', 'A', 'Y'],
    })
    expect(reordered.find((note) => note.id === a.id)?.status).toBe('done')
  })

  it('в начало, в конец и в пустую колонку', () => {
    expect(placeNote(board, a.id, 'done', 0).target).toEqual({
      status: 'done',
      prevId: null,
      nextId: x.id,
    })
    expect(placeNote(board, a.id, 'done', 2).target).toEqual({
      status: 'done',
      prevId: y.id,
      nextId: null,
    })
    expect(placeNote(board, a.id, 'review', 0).target).toEqual({
      status: 'review',
      prevId: null,
      nextId: null,
    })
  })

  it('не меняет исходный список и записку', () => {
    placeNote(board, a.id, 'done', 0)

    expect(titles(board)).toEqual(['A', 'X', 'B', 'C', 'Y'])
    expect(a.status).toBe('todo')
  })
})

describe('locate', () => {
  it('колонка и место записки; нет на доске — null', () => {
    const columns = groupByStatus(board)

    expect(locate(columns, b.id)).toEqual({ status: 'todo', index: 1 })
    expect(locate(columns, y.id)).toEqual({ status: 'done', index: 1 })
    expect(locate(columns, 'missing')).toBeNull()
  })
})

describe('dropSlot', () => {
  const columns = groupByStatus(board)

  it('в своей колонке занимает место карточки, на которую наведена', () => {
    expect(dropSlot(columns, a.id, { status: 'todo', overId: c.id, below: false })).toEqual({
      status: 'todo',
      index: 2,
    })
    expect(dropSlot(columns, c.id, { status: 'todo', overId: a.id, below: true })).toEqual({
      status: 'todo',
      index: 0,
    })
  })

  it('в чужой колонке встаёт перед карточкой или после неё — по половине', () => {
    expect(dropSlot(columns, a.id, { status: 'done', overId: y.id, below: false })).toEqual({
      status: 'done',
      index: 1,
    })
    expect(dropSlot(columns, a.id, { status: 'done', overId: y.id, below: true })).toEqual({
      status: 'done',
      index: 2,
    })
  })

  it('пустое место чужой колонки — последней; пустая колонка — первой', () => {
    expect(dropSlot(columns, a.id, { status: 'done', overId: null, below: false })).toEqual({
      status: 'done',
      index: 2,
    })
    expect(dropSlot(columns, a.id, { status: 'review', overId: null, below: false })).toEqual({
      status: 'review',
      index: 0,
    })
  })

  it('место не меняется — null', () => {
    // На себя, на пустое место своей колонки (промежуток между соседями) и на карточку не с доски.
    expect(dropSlot(columns, a.id, { status: 'todo', overId: a.id, below: false })).toBeNull()
    expect(dropSlot(columns, a.id, { status: 'todo', overId: null, below: false })).toBeNull()
    expect(dropSlot(columns, a.id, { status: 'done', overId: 'missing', below: false })).toBeNull()
    expect(dropSlot(columns, 'missing', { status: 'done', overId: x.id, below: false })).toBeNull()
  })

  it('результат годится для placeNote: карточка встаёт туда, куда навели', () => {
    const slot = dropSlot(columns, a.id, { status: 'done', overId: x.id, below: true })
    if (!slot) throw new Error('slot expected')

    expect(columnTitles(placeNote(board, a.id, slot.status, slot.index).reordered).done).toEqual([
      'X',
      'A',
      'Y',
    ])
  })
})

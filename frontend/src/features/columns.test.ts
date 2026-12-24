import { describe, expect, it } from 'vitest'
import type { Note } from '../api/notesApi'
import { makeNote } from '../test/makeNote'
import { groupByStatus, placeNote } from './columns'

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

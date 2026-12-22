import { describe, expect, it } from 'vitest'
import { moveItem, neighborsAt } from './reorder'

const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
const ids = (list: { id: string }[]) => list.map((item) => item.id)

describe('moveItem', () => {
  it('переносит элемент вниз и вверх, не меняя исходный массив', () => {
    expect(ids(moveItem(items, 0, 2))).toEqual(['b', 'c', 'a', 'd'])
    expect(ids(moveItem(items, 3, 0))).toEqual(['d', 'a', 'b', 'c'])
    expect(ids(items)).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('neighborsAt', () => {
  it('возвращает соседей, null на краях', () => {
    expect(neighborsAt(items, 0)).toEqual({ prevId: null, nextId: 'b' })
    expect(neighborsAt(items, 2)).toEqual({ prevId: 'b', nextId: 'd' })
    expect(neighborsAt(items, 3)).toEqual({ prevId: 'c', nextId: null })
  })
})

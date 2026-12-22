/** Новый массив, в котором элемент перенесён с позиции from на позицию to. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const result = [...items]
  const [moved] = result.splice(from, 1)
  result.splice(to, 0, moved)
  return result
}

/** id соседей элемента с индексом index; null на краю списка. */
export function neighborsAt(items: readonly { id: string }[], index: number) {
  return {
    prevId: items[index - 1]?.id ?? null,
    nextId: items[index + 1]?.id ?? null,
  }
}

import { describe, expect, it } from 'vitest'
import { closedSidebar, leavesForm, type SidebarMode, sidebarTransition } from './sidebar'

const view: SidebarMode = { kind: 'view', noteId: 'a' }
const create: SidebarMode = { kind: 'create', status: 'todo' }
const edit: SidebarMode = { kind: 'edit', noteId: 'a' }
const all: SidebarMode[] = [closedSidebar, view, create, edit]

// Строки таблицы переходов из урока 11, раздел 2.2.
describe('sidebarTransition', () => {
  it.each(all)('из любого режима ($kind) клик по карточке — просмотр этой записки', (mode) => {
    expect(sidebarTransition(mode, { type: 'open', noteId: 'b' })).toEqual({ kind: 'view', noteId: 'b' })
  })

  it.each(all)('из любого режима ($kind) «Новая записка» — создание в «К работе»', (mode) => {
    expect(sidebarTransition(mode, { type: 'create' })).toEqual({ kind: 'create', status: 'todo' })
  })

  it.each(all)('из любого режима ($kind) «+ Добавить» — создание в этой колонке', (mode) => {
    expect(sidebarTransition(mode, { type: 'create', status: 'review' })).toEqual({
      kind: 'create',
      status: 'review',
    })
  })

  it('из просмотра «Редактировать» — правка той же записки', () => {
    expect(sidebarTransition(view, { type: 'edit' })).toEqual({ kind: 'edit', noteId: 'a' })
  })

  it.each([create, edit])('из $kind «Сохранить» — просмотр сохранённой записки', (mode) => {
    expect(sidebarTransition(mode, { type: 'saved', noteId: 'n' })).toEqual({ kind: 'view', noteId: 'n' })
  })

  it('из правки «Отмена» — просмотр той же записки', () => {
    expect(sidebarTransition(edit, { type: 'cancel' })).toEqual({ kind: 'view', noteId: 'a' })
  })

  it('из создания «Отмена» — закрыт', () => {
    expect(sidebarTransition(create, { type: 'cancel' })).toEqual(closedSidebar)
  })

  it('из просмотра «Удалить» с подтверждением — закрыт', () => {
    expect(sidebarTransition(view, { type: 'deleted' })).toEqual(closedSidebar)
  })

  it.each(all)('из любого режима ($kind) Esc или «Закрыть» — закрыт', (mode) => {
    expect(sidebarTransition(mode, { type: 'close' })).toEqual(closedSidebar)
  })

  it('недопустимые действия режим не меняют', () => {
    expect(sidebarTransition(closedSidebar, { type: 'edit' })).toBe(closedSidebar)
    expect(sidebarTransition(create, { type: 'edit' })).toBe(create)
    expect(sidebarTransition(view, { type: 'saved', noteId: 'n' })).toBe(view)
    expect(sidebarTransition(view, { type: 'cancel' })).toBe(view)
    expect(sidebarTransition(edit, { type: 'deleted' })).toBe(edit)
  })
})

describe('leavesForm', () => {
  it('уход из формы: «Отмена», Esc, другая карточка, «Новая записка», «+ Добавить»', () => {
    for (const mode of [create, edit]) {
      expect(leavesForm(mode, { type: 'cancel' })).toBe(true)
      expect(leavesForm(mode, { type: 'close' })).toBe(true)
      expect(leavesForm(mode, { type: 'open', noteId: 'b' })).toBe(true)
      expect(leavesForm(mode, { type: 'create' })).toBe(true)
      expect(leavesForm(mode, { type: 'create', status: 'done' })).toBe(true)
    }
  })

  it('сохранение и действия вне формы уходом не считаются', () => {
    expect(leavesForm(edit, { type: 'saved', noteId: 'a' })).toBe(false)
    expect(leavesForm(view, { type: 'close' })).toBe(false)
    expect(leavesForm(closedSidebar, { type: 'create' })).toBe(false)
  })
})

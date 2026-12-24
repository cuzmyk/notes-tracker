import { DEFAULT_STATUS, type NoteStatus } from './statuses'

// Режим сайдбара — одно поле. id есть только у просмотра и правки:
// правка без записки не скомпилируется. У создания — колонка новой записки.
export type SidebarMode =
  | { kind: 'closed' }
  | { kind: 'view'; noteId: string }
  | { kind: 'create'; status: NoteStatus }
  | { kind: 'edit'; noteId: string }

export type SidebarAction =
  | { type: 'open'; noteId: string } // клик или Enter по карточке
  | { type: 'create'; status?: NoteStatus } // «Новая записка» (без status) или «+ Добавить» в колонке
  | { type: 'edit' } // «Редактировать»
  | { type: 'saved'; noteId: string } // «Сохранить» прошло успешно
  | { type: 'cancel' } // «Отмена»
  | { type: 'deleted' } // «Удалить» и подтверждение
  | { type: 'close' } // Esc или «Закрыть»

export const closedSidebar: SidebarMode = { kind: 'closed' }

/** Все переходы сайдбара. Действие, недопустимое в текущем режиме, режим не меняет. */
export function sidebarTransition(mode: SidebarMode, action: SidebarAction): SidebarMode {
  switch (action.type) {
    case 'open':
      return { kind: 'view', noteId: action.noteId }
    case 'create':
      return { kind: 'create', status: action.status ?? DEFAULT_STATUS }
    case 'edit':
      return mode.kind === 'view' ? { kind: 'edit', noteId: mode.noteId } : mode
    case 'saved':
      return isFormMode(mode) ? { kind: 'view', noteId: action.noteId } : mode
    case 'cancel':
      if (mode.kind === 'edit') return { kind: 'view', noteId: mode.noteId }
      if (mode.kind === 'create') return closedSidebar
      return mode
    case 'deleted':
      return mode.kind === 'view' ? closedSidebar : mode
    case 'close':
      return closedSidebar
  }
}

export function isFormMode(
  mode: SidebarMode,
): mode is { kind: 'create'; status: NoteStatus } | { kind: 'edit'; noteId: string } {
  return mode.kind === 'create' || mode.kind === 'edit'
}

/** Уводит ли действие из формы, где могут быть несохранённые изменения. */
export function leavesForm(mode: SidebarMode, action: SidebarAction): boolean {
  if (!isFormMode(mode) || action.type === 'saved') {
    return false
  }
  return sidebarTransition(mode, action) !== mode
}

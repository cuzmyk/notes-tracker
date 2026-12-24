import {
  keepPreviousData,
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useEffect } from 'react'
import type { Credentials } from '../features/credentials'
import type { NoteDraft } from '../features/noteDraft'
import { getMe, login, register } from './authApi'
import {
  createNote,
  deleteNote,
  listNotes,
  listTags,
  type MoveTarget,
  moveNote,
  type Note,
  updateNote,
} from './notesApi'
import { getToken, startSession, subscribeToSession } from './session'

// Данные с сервера живут в кэше TanStack Query: компоненты не копируют их в state.
// После любой мутации кэш записок и тегов объявляется устаревшим и перезапрашивается.

export const queryKeys = {
  notes: ['notes'] as const,
  /** Теги сортируются: выбор «а, б» и «б, а» — один запрос. */
  noteList: (tags: readonly string[] = []) => ['notes', [...tags].sort()] as const,
  tags: ['tags'] as const,
  me: ['me'] as const,
}

export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: 1 } } })
}

/** Записки доски по position; с тегами — фильтр «любой из выбранных» на сервере. */
export function useNotes(tags: readonly string[] = []) {
  return useQuery({
    queryKey: queryKeys.noteList(tags),
    queryFn: () => listNotes([...tags].sort()),
    // При смене фильтра доска показывает прежний список, пока не придёт новый.
    placeholderData: keepPreviousData,
  })
}

export function useTags() {
  return useQuery({ queryKey: queryKeys.tags, queryFn: listTags })
}

/** Текущий пользователь; без токена запрос не идёт. */
export function useMe(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.me, queryFn: getMe, enabled })
}

/**
 * Кэш запросов принадлежит одному пользователю. При любой смене токена — выход,
 * 401, вход, другой пользователь в соседней вкладке — кэш очищается целиком,
 * поэтому записки прежнего пользователя не мелькают у следующего.
 */
export function useClearCacheOnSessionChange() {
  const queryClient = useQueryClient()
  useEffect(() => {
    let token = getToken()
    return subscribeToSession(() => {
      const next = getToken()
      if (next === token) return
      token = next
      queryClient.clear()
    })
  }, [queryClient])
}

/** Вход: токен сохраняется в сессии (docs/adr/0004). */
export function useLogin() {
  return useMutation({
    mutationFn: ({ email, password }: Credentials) => login(email, password),
    onSuccess: startSession,
  })
}

/** Регистрация и сразу вход теми же email и паролем. */
export function useRegister() {
  return useMutation({
    mutationFn: async ({ email, password }: Credentials) => {
      await register(email, password)
      return login(email, password)
    },
    onSuccess: startSession,
  })
}

function useRefreshNotes() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.notes }),
      queryClient.invalidateQueries({ queryKey: queryKeys.tags }),
    ])
}

// onSettled возвращает промис: mutateAsync завершается, когда списки уже перезапрошены,
// поэтому просмотр после сохранения сразу видит новые данные.

export function useCreateNote() {
  const refresh = useRefreshNotes()
  return useMutation({
    mutationFn: ({ draft, status }: { draft: NoteDraft; status?: Note['status'] }) =>
      createNote(draft, status),
    onSettled: refresh,
  })
}

export function useUpdateNote() {
  const refresh = useRefreshNotes()
  return useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: NoteDraft }) => updateNote(id, draft),
    onSettled: refresh,
  })
}

export function useDeleteNote() {
  const refresh = useRefreshNotes()
  return useMutation({ mutationFn: (id: string) => deleteNote(id), onSettled: refresh })
}

interface MoveVariables {
  id: string
  /** Колонка и соседи в ней (features/columns: placeNote). */
  target: MoveTarget
  /** Полный список в новом порядке — показывается сразу, до ответа сервера. */
  reordered: Note[]
}

/**
 * Перестановка и смена статуса. До ответа сервера полный список показывает
 * новый порядок, а отфильтрованные — новый статус записки; при ошибке все
 * списки возвращаются к прежним.
 */
export function useMoveNote() {
  const queryClient = useQueryClient()
  const refresh = useRefreshNotes()
  const fullList = queryKeys.noteList()
  return useMutation({
    mutationFn: ({ id, target }: MoveVariables) => moveNote(id, target),
    onMutate: async ({ id, target, reordered }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notes })
      const previous = queryClient.getQueriesData<Note[]>({ queryKey: queryKeys.notes })
      const status = target.status
      if (status) {
        queryClient.setQueriesData<Note[]>({ queryKey: queryKeys.notes }, (list) =>
          list?.map((note) => (note.id === id ? { ...note, status } : note)),
        )
      }
      queryClient.setQueryData(fullList, reordered)
      return { previous }
    },
    onError: (_error, _variables, context) => {
      for (const [key, list] of context?.previous ?? []) queryClient.setQueryData(key, list)
    },
    onSettled: refresh,
  })
}

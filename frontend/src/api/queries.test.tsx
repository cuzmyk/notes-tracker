import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { installFakeApi } from '../test/fakeApi'
import { makeNote } from '../test/makeNote'
import type { Note } from './notesApi'
import { queryKeys, useCreateNote, useMoveNote } from './queries'

function setup(notes: Note[]) {
  const api = installFakeApi(notes)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  queryClient.setQueryData(queryKeys.noteList(), notes)
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const cachedTitles = () =>
    queryClient.getQueryData<Note[]>(queryKeys.noteList())?.map((note) => note.title)
  return { api, queryClient, wrapper, cachedTitles }
}

describe('queryKeys', () => {
  it('порядок выбора тегов не создаёт разные запросы', () => {
    expect(queryKeys.noteList(['б', 'а'])).toEqual(queryKeys.noteList(['а', 'б']))
  })
})

describe('useMoveNote', () => {
  const a = makeNote({ title: 'A', position: 1024 })
  const b = makeNote({ title: 'B', position: 2048 })

  it('показывает новый порядок до ответа сервера', async () => {
    const { api, wrapper, cachedTitles } = setup([a, b])
    const gate = api.hold('POST', `/api/notes/${a.id}/move`)
    const { result } = renderHook(() => useMoveNote(), { wrapper })

    act(() => {
      result.current.mutate({ id: a.id, target: { prevId: b.id, nextId: null }, reordered: [b, a] })
    })

    await waitFor(() => expect(cachedTitles()).toEqual(['B', 'A']))
    gate.release()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(api.notes().map((note) => note.title)).toEqual(['B', 'A'])
  })

  it('при ошибке сервера возвращает прежний порядок', async () => {
    const { api, wrapper, cachedTitles } = setup([a, b])
    api.respondOnce('POST', `/api/notes/${a.id}/move`, () => new Response(null, { status: 500 }))
    const { result } = renderHook(() => useMoveNote(), { wrapper })

    act(() => {
      result.current.mutate({ id: a.id, target: { prevId: b.id, nextId: null }, reordered: [b, a] })
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(cachedTitles()).toEqual(['A', 'B'])
  })

  describe('смена статуса при активном фильтре', () => {
    const tagged = makeNote({ title: 'T', tags: ['дом'], status: 'todo' })
    const filtered = queryKeys.noteList(['дом'])
    const toDone = {
      id: tagged.id,
      target: { status: 'done' as const, prevId: null, nextId: null },
      reordered: [{ ...tagged, status: 'done' as const }],
    }

    function setupFiltered() {
      const context = setup([tagged])
      context.queryClient.setQueryData(filtered, [tagged])
      const statusIn = (key: readonly unknown[]) =>
        context.queryClient.getQueryData<Note[]>(key)?.[0].status
      return { ...context, statusIn }
    }

    it('новый статус сразу виден и в отфильтрованном списке', async () => {
      const { api, wrapper, statusIn } = setupFiltered()
      const gate = api.hold('POST', `/api/notes/${tagged.id}/move`)
      const { result } = renderHook(() => useMoveNote(), { wrapper })

      act(() => result.current.mutate(toDone))

      await waitFor(() => expect(statusIn(filtered)).toBe('done'))
      expect(statusIn(queryKeys.noteList())).toBe('done')
      gate.release()
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
    })

    it('при ошибке сервера оба списка возвращаются к прежнему статусу', async () => {
      const { api, wrapper, statusIn } = setupFiltered()
      api.respondOnce('POST', `/api/notes/${tagged.id}/move`, () => new Response(null, { status: 500 }))
      const { result } = renderHook(() => useMoveNote(), { wrapper })

      act(() => result.current.mutate(toDone))

      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(statusIn(filtered)).toBe('todo')
      expect(statusIn(queryKeys.noteList())).toBe('todo')
    })
  })
})

describe('мутации', () => {
  it('после создания кэш записок и тегов объявлен устаревшим к завершению mutateAsync', async () => {
    const { api, wrapper, queryClient } = setup([])
    queryClient.setQueryData(queryKeys.tags, [])
    const { result } = renderHook(() => useCreateNote(), { wrapper })

    await act(() =>
      result.current.mutateAsync({ draft: { title: 'Новая', body: '', tags: ['дом'] } }),
    )

    expect(queryClient.getQueryState(queryKeys.noteList())?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(queryKeys.tags)?.isInvalidated).toBe(true)
    expect(api.requests.map((request) => request.method)).toEqual(['POST'])
  })
})

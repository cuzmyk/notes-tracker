import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  endSession,
  getToken,
  isSessionExpired,
  startSession,
  subscribeToSession,
  useSessionExpired,
  useToken,
} from './session'

// Ключ хранения — часть записи 0004: по нему соседние вкладки узнают о смене сессии.
const TOKEN_KEY = 'notes-tracker:token'

/** Другая вкладка меняет localStorage: здесь об этом говорит только событие storage. */
function changeInAnotherTab(token: string | null) {
  if (token === null) localStorage.removeItem(TOKEN_KEY)
  else localStorage.setItem(TOKEN_KEY, token)
  window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_KEY }))
}

describe('session', () => {
  it('вход сохраняет токен и снимает отметку «истекла»', () => {
    endSession({ expired: true })

    startSession('token-1')

    expect(getToken()).toBe('token-1')
    expect(isSessionExpired()).toBe(false)
  })

  it('выход стирает токен без отметки, отказ сервера — с отметкой', () => {
    startSession('token-1')
    endSession({ expired: true })
    expect(getToken()).toBeNull()
    expect(isSessionExpired()).toBe(true)

    endSession()
    expect(isSessionExpired()).toBe(false)
  })

  it('подписчики узнают о входе и выходе; после отписки — нет', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeToSession(listener)

    startSession('token-1')
    endSession()
    expect(listener).toHaveBeenCalledTimes(2)

    unsubscribe()
    startSession('token-2')
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('useToken видит вход и выход в соседней вкладке', () => {
    const { result } = renderHook(() => useToken())
    expect(result.current).toBeNull()

    act(() => changeInAnotherTab('token-from-other-tab'))
    expect(result.current).toBe('token-from-other-tab')

    act(() => changeInAnotherTab(null))
    expect(result.current).toBeNull()
  })

  it('событие storage про другие ключи подписчиков не будит', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeToSession(listener)

    window.dispatchEvent(new StorageEvent('storage', { key: 'something-else' }))

    expect(listener).not.toHaveBeenCalled()
    unsubscribe()
  })

  it('useSessionExpired следит за отметкой «истекла»', () => {
    const { result } = renderHook(() => useSessionExpired())
    expect(result.current).toBe(false)

    act(() => endSession({ expired: true }))
    expect(result.current).toBe(true)

    act(() => startSession('token-1'))
    expect(result.current).toBe(false)
  })
})

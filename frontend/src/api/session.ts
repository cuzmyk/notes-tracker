import { useSyncExternalStore } from 'react'

// Сессия на фронте — токен входа в localStorage (docs/adr/0004). Отметка «сессия
// истекла» живёт в sessionStorage: её показывает страница входа, новый вход её снимает.
// Компоненты читают сессию хуками ниже и перерисовываются при её смене — и в этой
// вкладке, и (событие storage) в соседних.

const TOKEN_KEY = 'notes-tracker:token'
const EXPIRED_KEY = 'notes-tracker:session-expired'

const listeners = new Set<() => void>()

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function isSessionExpired(): boolean {
  return sessionStorage.getItem(EXPIRED_KEY) === '1'
}

/** Вход: новый токен; отметка об истёкшей сессии снимается. */
export function startSession(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
  sessionStorage.removeItem(EXPIRED_KEY)
  notify()
}

/** Выход (expired: false) или сервер отверг токен (expired: true): токен стирается. */
export function endSession({ expired = false }: { expired?: boolean } = {}): void {
  localStorage.removeItem(TOKEN_KEY)
  if (expired) sessionStorage.setItem(EXPIRED_KEY, '1')
  else sessionStorage.removeItem(EXPIRED_KEY)
  notify()
}

/** Подписка на смену сессии; возвращает отписку. */
export function subscribeToSession(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    // key === null — localStorage очищен целиком.
    if (event.key === TOKEN_KEY || event.key === null) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function notify() {
  for (const listener of [...listeners]) listener()
}

export function useToken(): string | null {
  return useSyncExternalStore(subscribeToSession, getToken)
}

export function useSessionExpired(): boolean {
  return useSyncExternalStore(subscribeToSession, isSessionExpired)
}

/**
 * Куда вернуть после входа: путь, с которого защищённый маршрут увёл на /login
 * (state.from). Только путь этого приложения: «//host» и полные адреса — на доску.
 */
export function returnPath(state: unknown): string {
  const from = typeof state === 'object' && state !== null && 'from' in state ? state.from : undefined
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && from !== '/login') {
    return from
  }
  return '/'
}

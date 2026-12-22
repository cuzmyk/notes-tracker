import { endSession, getToken } from './session'

// Единственное место, где фронт вызывает fetch (docs/adr/0004). Здесь и только здесь:
// - заголовок Authorization с токеном;
// - сбой сети → ApiError со status 0;
// - 401 на запрос с токеном → конец сессии с отметкой «истекла». Кэш запросов очищают
//   подписчики сессии (useClearCacheOnSessionChange), на /login уводит защищённый маршрут.
// Остальные ответы возвращаются как есть: 404 и 422 каждый ресурс разбирает по-своему.

/** Неуспешный ответ, который вызывающий не разобрал сам, или сбой сети (status 0). */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Сервер не принял токен: сессия уже закончена. */
export class UnauthorizedError extends ApiError {
  constructor() {
    super(401, 'Unauthorized')
    this.name = 'UnauthorizedError'
  }
}

export interface ApiRequestOptions {
  method?: string
  /** Тело JSON. */
  json?: unknown
  /** Тело формы application/x-www-form-urlencoded (вход по OAuth2). */
  form?: Record<string, string>
  /** false — запрос без токена, и 401 не заканчивает сессию (вход, регистрация). */
  auth?: boolean
}

/** Запрос к /api{path}. Пути относительные: в разработке /api проксирует Vite. */
export async function apiFetch(
  path: string,
  { method = 'GET', json, form, auth = true }: ApiRequestOptions = {},
): Promise<Response> {
  const token = auth ? getToken() : null
  const headers: Record<string, string> = {}
  if (json !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: json !== undefined ? JSON.stringify(json) : form ? new URLSearchParams(form) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Network error')
  }

  if (response.status === 401 && auth) {
    // Ответ на запрос со старым токеном не выводит того, кто уже вошёл заново.
    if (token !== null && token === getToken()) endSession({ expired: true })
    throw new UnauthorizedError()
  }
  return response
}

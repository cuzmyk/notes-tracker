import { describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch, UnauthorizedError } from './client'
import { getToken, isSessionExpired, startSession } from './session'

function stubFetch(reply: () => Response | Promise<Response> = () => new Response(null, { status: 204 })) {
  const fetchMock = vi.fn<typeof fetch>(async () => reply())
  vi.stubGlobal('fetch', fetchMock)
  const sent = () => {
    const [url, init] = fetchMock.mock.calls.at(-1)!
    return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers) }
  }
  return { fetchMock, sent }
}

describe('apiFetch', () => {
  it('ставит заголовок Authorization с токеном из сессии', async () => {
    startSession('token-1')
    const { sent } = stubFetch()

    await apiFetch('/notes')

    expect(sent().url).toBe('/api/notes')
    expect(sent().headers.get('Authorization')).toBe('Bearer token-1')
  })

  it('без токена заголовка Authorization нет', async () => {
    const { sent } = stubFetch()

    await apiFetch('/notes')

    expect(sent().headers.has('Authorization')).toBe(false)
  })

  it('тело JSON отправляет с Content-Type application/json', async () => {
    const { sent } = stubFetch()

    await apiFetch('/notes', { method: 'POST', json: { title: 'Купить хлеб' } })

    expect(sent().init.method).toBe('POST')
    expect(sent().headers.get('Content-Type')).toBe('application/json')
    expect(sent().init.body).toBe('{"title":"Купить хлеб"}')
  })

  it('сбой сети превращает в ApiError со status 0', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(apiFetch('/notes')).rejects.toMatchObject({ name: 'ApiError', status: 0 })
  })

  it('остальные ответы возвращает как есть: 404 и 422 разбирает вызывающий', async () => {
    stubFetch(() => new Response(null, { status: 404 }))

    const response = await apiFetch('/notes/missing')

    expect(response.status).toBe(404)
  })

  it('401 на запрос с текущим токеном заканчивает сессию с отметкой «истекла»', async () => {
    startSession('token-1')
    stubFetch(() => new Response(null, { status: 401 }))

    const result = apiFetch('/notes')

    await expect(result).rejects.toBeInstanceOf(UnauthorizedError)
    await expect(result).rejects.toBeInstanceOf(ApiError)
    expect(getToken()).toBeNull()
    expect(isSessionExpired()).toBe(true)
  })

  it('401 на запрос со старым токеном не выводит того, кто уже вошёл заново', async () => {
    startSession('token-1')
    stubFetch(() => {
      // Пока запрос шёл, пользователь вышел и вошёл снова.
      startSession('token-2')
      return new Response(null, { status: 401 })
    })

    await expect(apiFetch('/notes')).rejects.toBeInstanceOf(UnauthorizedError)
    expect(getToken()).toBe('token-2')
    expect(isSessionExpired()).toBe(false)
  })

  it('с auth: false не шлёт токен, а 401 возвращает как ответ и сессию не трогает', async () => {
    startSession('token-1')
    const { sent } = stubFetch(() => new Response(null, { status: 401 }))

    const response = await apiFetch('/auth/login', { method: 'POST', form: { username: 'a', password: 'b' }, auth: false })

    expect(response.status).toBe(401)
    expect(sent().headers.has('Authorization')).toBe(false)
    expect(getToken()).toBe('token-1')
    expect(isSessionExpired()).toBe(false)
  })
})

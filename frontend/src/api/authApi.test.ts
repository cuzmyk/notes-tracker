import { describe, expect, it } from 'vitest'
import { installFakeApi, validationErrorAt } from '../test/fakeApi'
import {
  CredentialsValidationError,
  EmailTakenError,
  getMe,
  InvalidCredentialsError,
  login,
  register,
} from './authApi'
import { ApiError } from './client'
import { getToken, isSessionExpired, startSession } from './session'

const ALICE = { email: 'alice@example.com', password: 'correct-horse-battery' }

/** Как запрос ушёл бы в сеть: метод, заголовки и тело — по объекту Request. */
function lastRequestOnWire(fake: ReturnType<typeof installFakeApi>) {
  const [url, init] = fake.fetch.mock.calls.at(-1)!
  return new Request(new URL(String(url), 'http://localhost'), init)
}

describe('login', () => {
  it('отправляет форму application/x-www-form-urlencoded с полями username и password', async () => {
    const fake = installFakeApi([], { users: [ALICE] })

    const token = await login(ALICE.email, ALICE.password)

    expect(token).toEqual(expect.any(String))
    const request = lastRequestOnWire(fake)
    expect(request.method).toBe('POST')
    expect(new URL(request.url).pathname).toBe('/api/auth/login')
    expect(request.headers.get('Content-Type')).toMatch(/^application\/x-www-form-urlencoded/)
    expect(Object.fromEntries(new URLSearchParams(await request.text()))).toEqual({
      username: ALICE.email,
      password: ALICE.password,
    })
  })

  it('не шлёт старый токен', async () => {
    startSession('stale-token')
    const fake = installFakeApi([], { users: [ALICE] })

    await login(ALICE.email, ALICE.password)

    expect(lastRequestOnWire(fake).headers.has('Authorization')).toBe(false)
  })

  it('401 — неверные данные, а не конец сессии', async () => {
    startSession('token-of-someone')
    installFakeApi([], { users: [ALICE] })

    await expect(login(ALICE.email, 'wrong-password')).rejects.toBeInstanceOf(InvalidCredentialsError)
    expect(getToken()).toBe('token-of-someone')
    expect(isSessionExpired()).toBe(false)
  })

  it('другая ошибка сервера — ApiError со статусом', async () => {
    const fake = installFakeApi([], { users: [ALICE] })
    fake.respondOnce('POST', '/api/auth/login', () => new Response(null, { status: 500 }))

    await expect(login(ALICE.email, ALICE.password)).rejects.toMatchObject({ name: 'ApiError', status: 500 })
  })
})

describe('register', () => {
  it('отправляет email и пароль в JSON и возвращает пользователя', async () => {
    const fake = installFakeApi([], { users: [] })

    const user = await register('bob@example.com', 'another-long-password')

    expect(user).toMatchObject({ email: 'bob@example.com' })
    const request = lastRequestOnWire(fake)
    expect(request.headers.get('Content-Type')).toBe('application/json')
    expect(await request.json()).toEqual({ email: 'bob@example.com', password: 'another-long-password' })
  })

  it('409 — EmailTakenError', async () => {
    installFakeApi([], { users: [ALICE] })

    await expect(register(ALICE.email, 'whatever-password')).rejects.toBeInstanceOf(EmailTakenError)
  })

  it('422 — ошибки у тех полей, которые сервер не принял', async () => {
    const fake = installFakeApi([], { users: [] })
    fake.respondOnce('POST', '/api/auth/register', () => validationErrorAt('password'))

    const error = await register('bob@example.com', 'x').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(CredentialsValidationError)
    expect((error as CredentialsValidationError).errors).toEqual({ password: 'Сервер не принял этот пароль' })
  })

  it('422 без знакомых полей — ApiError', async () => {
    const fake = installFakeApi([], { users: [] })
    fake.respondOnce('POST', '/api/auth/register', () => validationErrorAt('nickname'))

    const error = await register('bob@example.com', 'another-long-password').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).not.toBeInstanceOf(CredentialsValidationError)
  })
})

describe('getMe', () => {
  it('возвращает пользователя по токену из сессии', async () => {
    installFakeApi([], { users: [ALICE] })
    startSession(await login(ALICE.email, ALICE.password))

    await expect(getMe()).resolves.toMatchObject({ email: ALICE.email })
  })
})

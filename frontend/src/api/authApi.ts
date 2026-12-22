import type { CredentialsErrors } from '../features/credentials'
import { ApiError, apiFetch } from './client'
import type { components } from './schema'

// Регистрация, вход и текущий пользователь (docs/contract.md, «Пользователи и вход»).
// Вход и регистрация идут без токена: их 401 — неверные данные, а не конец сессии.

/** Пользователь — тип из схемы API. */
export type User = components['schemas']['User']
type Token = components['schemas']['Token']
type ValidationErrorItem = components['schemas']['ValidationError']

/** 401 при входе: неверный email или пароль — сервер не говорит, что именно. */
export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid credentials')
    this.name = 'InvalidCredentialsError'
  }
}

/** 409 при регистрации. */
export class EmailTakenError extends Error {
  constructor() {
    super('Email already registered')
    this.name = 'EmailTakenError'
  }
}

/** 422 при регистрации: какие поля сервер не принял. */
export class CredentialsValidationError extends Error {
  readonly errors: CredentialsErrors

  constructor(errors: CredentialsErrors) {
    super('Validation failed')
    this.name = 'CredentialsValidationError'
    this.errors = errors
  }
}

const SERVER_REJECTED: Required<CredentialsErrors> = {
  email: 'Сервер не принял этот email',
  password: 'Сервер не принял этот пароль',
}

/** Вход по стандарту OAuth2: форма, email — в поле username. Возвращает токен. */
export async function login(email: string, password: string): Promise<string> {
  const response = await apiFetch('/auth/login', {
    method: 'POST',
    form: { username: email, password },
    auth: false,
  })
  if (response.status === 401) throw new InvalidCredentialsError()
  if (!response.ok) throw new ApiError(response.status, `HTTP ${response.status}`)
  const token: Token = await response.json()
  return token.access_token
}

/** Регистрация; токен не выдаётся — после неё нужен вход. */
export async function register(email: string, password: string): Promise<User> {
  const response = await apiFetch('/auth/register', {
    method: 'POST',
    json: { email, password },
    auth: false,
  })
  if (response.ok) return response.json()
  if (response.status === 409) throw new EmailTakenError()
  if (response.status === 422) {
    const body: { detail?: ValidationErrorItem[] } = await response.json().catch(() => ({}))
    const errors: CredentialsErrors = {}
    for (const item of body.detail ?? []) {
      const field = (['email', 'password'] as const).find((name) => item.loc[1] === name)
      if (field) errors[field] = SERVER_REJECTED[field]
    }
    if (Object.keys(errors).length > 0) throw new CredentialsValidationError(errors)
  }
  throw new ApiError(response.status, `HTTP ${response.status}`)
}

export async function getMe(): Promise<User> {
  const response = await apiFetch('/me')
  if (!response.ok) throw new ApiError(response.status, `HTTP ${response.status}`)
  return response.json()
}

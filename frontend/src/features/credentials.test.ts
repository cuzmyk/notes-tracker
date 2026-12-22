import { describe, expect, it } from 'vitest'
import { validateCredentials } from './credentials'

const login = { newAccount: false }
const signup = { newAccount: true }

describe('validateCredentials', () => {
  it('вход: нужны только заполненные поля', () => {
    expect(validateCredentials({ email: '', password: '' }, login)).toEqual({
      email: 'Введите email',
      password: 'Введите пароль',
    })
    expect(validateCredentials({ email: 'кто-то', password: 'x' }, login)).toEqual({})
  })

  it('регистрация: форма email проверяется после обрезки пробелов', () => {
    expect(validateCredentials({ email: ' alice@example.com ', password: '12345678' }, signup)).toEqual({})
    expect(validateCredentials({ email: 'alice@example', password: '12345678' }, signup)).toEqual({
      email: 'Введите email в формате name@example.com',
    })
  })

  it('регистрация: пароль от 8 до 128 символов Unicode', () => {
    const error = { password: 'Пароль: от 8 до 128 символов' }
    const check = (password: string) =>
      validateCredentials({ email: 'alice@example.com', password }, signup)

    expect(check('x'.repeat(7))).toEqual(error)
    expect(check('😀'.repeat(8))).toEqual({})
    expect(check('x'.repeat(128))).toEqual({})
    expect(check('x'.repeat(129))).toEqual(error)
  })
})

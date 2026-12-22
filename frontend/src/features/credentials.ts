import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './limits'
import { charLength } from './noteDraft'

/** Email и пароль из форм входа и регистрации. */
export interface Credentials {
  email: string
  password: string
}

export interface CredentialsErrors {
  email?: string
  password?: string
}

export const PASSWORD_RULE = `От ${PASSWORD_MIN_LENGTH} до ${PASSWORD_MAX_LENGTH} символов`

// Грубая проверка формы адреса: точную делает сервер.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Ошибки полей. Вход проверяет только, что поля заполнены: правила пароля
 * подсказали бы, каких паролей точно нет. Регистрация (newAccount) — ещё форму
 * email и длину пароля, как сервер.
 */
export function validateCredentials(
  { email, password }: Credentials,
  { newAccount }: { newAccount: boolean },
): CredentialsErrors {
  const errors: CredentialsErrors = {}
  const trimmedEmail = email.trim()
  if (!trimmedEmail) errors.email = 'Введите email'
  else if (newAccount && !EMAIL_SHAPE.test(trimmedEmail)) {
    errors.email = 'Введите email в формате name@example.com'
  }

  const length = charLength(password)
  if (length === 0) errors.password = 'Введите пароль'
  else if (newAccount && (length < PASSWORD_MIN_LENGTH || length > PASSWORD_MAX_LENGTH)) {
    errors.password = `Пароль: ${PASSWORD_RULE.toLowerCase()}`
  }
  return errors
}

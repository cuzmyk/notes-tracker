import { type FormEvent, type ReactNode, useId, useRef, useState } from 'react'
import type { Credentials, CredentialsErrors } from '../../features/credentials'
import styles from './AuthForm.module.css'

export interface AuthFormProps {
  title: string
  submitLabel: string
  /** current-password — вход, new-password — регистрация: подсказка менеджерам паролей. */
  passwordAutoComplete: 'current-password' | 'new-password'
  passwordHint?: string
  /** Проверка полей перед отправкой; ошибки появляются после попытки отправить. */
  validate: (credentials: Credentials) => CredentialsErrors
  onSubmit: (credentials: Credentials) => void
  /** Запрос идёт — кнопка недоступна. */
  pending?: boolean
  /** Общая ошибка от сервера над кнопкой. */
  error?: string | null
  /** Ошибки сервера по полям; показываются до следующей отправки. */
  fieldErrors?: CredentialsErrors
  /** Сообщение над формой, например «Сессия истекла, войдите снова». */
  notice?: string | null
  /** Ссылка на соседнюю страницу под формой. */
  footer?: ReactNode
}

export function AuthForm({
  title,
  submitLabel,
  passwordAutoComplete,
  passwordHint,
  validate,
  onSubmit,
  pending = false,
  error,
  fieldErrors,
  notice,
  footer,
}: AuthFormProps) {
  const ids = {
    title: useId(),
    email: useId(),
    emailError: useId(),
    password: useId(),
    passwordHint: useId(),
    passwordError: useId(),
  }
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  const localErrors = submitAttempted ? validate({ email, password }) : {}
  const emailError = localErrors.email ?? fieldErrors?.email
  const passwordError = localErrors.password ?? fieldErrors?.password

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitAttempted(true)
    const credentials = { email: email.trim(), password }
    const errors = validate(credentials)
    if (errors.email || errors.password) {
      ;(errors.email ? emailRef : passwordRef).current?.focus()
      return
    }
    onSubmit(credentials)
  }

  const describedBy = (...items: Array<string | false | undefined>) =>
    items.filter(Boolean).join(' ') || undefined

  return (
    <section className={styles.card} aria-labelledby={ids.title}>
      <h2 id={ids.title} className={styles.title}>
        {title}
      </h2>
      {notice && (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      )}
      <form className={styles.form} noValidate onSubmit={handleSubmit}>
        <div className={styles.field}>
          <label htmlFor={ids.email}>Email</label>
          <input
            ref={emailRef}
            id={ids.email}
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={describedBy(emailError && ids.emailError)}
          />
          {emailError && (
            <p id={ids.emailError} className={styles.error}>
              {emailError}
            </p>
          )}
        </div>
        <div className={styles.field}>
          <label htmlFor={ids.password}>Пароль</label>
          <input
            ref={passwordRef}
            id={ids.password}
            type="password"
            autoComplete={passwordAutoComplete}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={describedBy(
              passwordHint && ids.passwordHint,
              passwordError && ids.passwordError,
            )}
          />
          {passwordHint && (
            <p id={ids.passwordHint} className={styles.hint}>
              {passwordHint}
            </p>
          )}
          {passwordError && (
            <p id={ids.passwordError} className={styles.error}>
              {passwordError}
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {submitLabel}
        </button>
      </form>
      {footer && <p className={styles.footer}>{footer}</p>}
    </section>
  )
}

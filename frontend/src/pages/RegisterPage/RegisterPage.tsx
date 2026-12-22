import { Link, Navigate } from 'react-router'
import { CredentialsValidationError, EmailTakenError } from '../../api/authApi'
import { useRegister } from '../../api/queries'
import { useToken } from '../../api/session'
import { AuthForm } from '../../components/AuthForm'
import { type CredentialsErrors, PASSWORD_RULE, validateCredentials } from '../../features/credentials'

export function RegisterPage() {
  const token = useToken()
  const registerMutation = useRegister()

  // После регистрации вход происходит сразу (useRegister) — и на доску.
  if (token) return <Navigate to="/" replace />

  const failure = registerMutation.error
  let fieldErrors: CredentialsErrors | undefined
  let error: string | null = null
  if (failure instanceof EmailTakenError) fieldErrors = { email: 'Этот email уже зарегистрирован' }
  else if (failure instanceof CredentialsValidationError) fieldErrors = failure.errors
  else if (failure) error = 'Не удалось зарегистрироваться. Попробуйте ещё раз'

  return (
    <AuthForm
      title="Регистрация"
      submitLabel="Зарегистрироваться"
      passwordAutoComplete="new-password"
      passwordHint={PASSWORD_RULE}
      validate={(credentials) => validateCredentials(credentials, { newAccount: true })}
      onSubmit={(credentials) => registerMutation.mutate(credentials)}
      pending={registerMutation.isPending}
      error={error}
      fieldErrors={fieldErrors}
      footer={
        <>
          Уже есть аккаунт? <Link to="/login">Войти</Link>
        </>
      }
    />
  )
}

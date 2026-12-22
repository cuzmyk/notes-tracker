import { Link, Navigate, useLocation } from 'react-router'
import { InvalidCredentialsError } from '../../api/authApi'
import { useLogin } from '../../api/queries'
import { useSessionExpired, useToken } from '../../api/session'
import { AuthForm } from '../../components/AuthForm'
import { validateCredentials } from '../../features/credentials'
import { returnPath } from '../../features/returnPath'

export function LoginPage() {
  const token = useToken()
  const expired = useSessionExpired()
  const location = useLocation()
  const loginMutation = useLogin()

  // Вошли (или уже были внутри) — туда, откуда увёл защищённый маршрут.
  if (token) return <Navigate to={returnPath(location.state)} replace />

  const failure = loginMutation.error
  const error =
    failure instanceof InvalidCredentialsError
      ? 'Неверный email или пароль'
      : failure
        ? 'Не удалось войти. Попробуйте ещё раз'
        : null

  return (
    <AuthForm
      title="Вход"
      submitLabel="Войти"
      passwordAutoComplete="current-password"
      validate={(credentials) => validateCredentials(credentials, { newAccount: false })}
      onSubmit={(credentials) => loginMutation.mutate(credentials)}
      pending={loginMutation.isPending}
      error={error}
      notice={expired ? 'Сессия истекла, войдите снова' : null}
      footer={
        <>
          Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
        </>
      }
    />
  )
}

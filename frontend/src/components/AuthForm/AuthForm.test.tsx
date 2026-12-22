import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { validateCredentials } from '../../features/credentials'
import { AuthForm, type AuthFormProps } from './AuthForm'

function renderForm(props: Partial<AuthFormProps> = {}) {
  const onSubmit = vi.fn()
  render(
    <AuthForm
      title="Вход"
      submitLabel="Войти"
      passwordAutoComplete="current-password"
      validate={(credentials) => validateCredentials(credentials, { newAccount: false })}
      onSubmit={onSubmit}
      {...props}
    />,
  )
  return { onSubmit, user: userEvent.setup() }
}

describe('AuthForm', () => {
  it('отправляет email без пробелов по краям и пароль как есть', async () => {
    const { onSubmit, user } = renderForm()

    await user.type(screen.getByLabelText('Email'), '  alice@example.com ')
    await user.type(screen.getByLabelText('Пароль'), ' секрет ')
    await user.click(screen.getByRole('button', { name: 'Войти' }))

    expect(onSubmit).toHaveBeenCalledWith({ email: 'alice@example.com', password: ' секрет ' })
  })

  it('ошибки полей появляются только после попытки отправить, фокус — на первое поле с ошибкой', async () => {
    const { onSubmit, user } = renderForm()
    expect(screen.queryByText('Введите email')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Войти' }))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Введите email')
    expect(screen.getByLabelText('Пароль')).toHaveAccessibleDescription('Введите пароль')
    expect(screen.getByLabelText('Email')).toHaveFocus()
  })

  it('поле пароля скрывает ввод и подсказывает менеджеру паролей', () => {
    renderForm({ passwordAutoComplete: 'new-password', passwordHint: 'От 8 до 128 символов' })

    const password = screen.getByLabelText('Пароль')
    expect(password).toHaveAttribute('type', 'password')
    expect(password).toHaveAttribute('autocomplete', 'new-password')
    expect(password).toHaveAccessibleDescription('От 8 до 128 символов')
  })

  it('показывает сообщение, ошибку сервера и ошибки сервера у полей', () => {
    renderForm({
      notice: 'Сессия истекла, войдите снова',
      error: 'Неверный email или пароль',
      fieldErrors: { email: 'Этот email уже зарегистрирован' },
    })

    expect(screen.getByRole('status')).toHaveTextContent('Сессия истекла, войдите снова')
    expect(screen.getByRole('alert')).toHaveTextContent('Неверный email или пароль')
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Этот email уже зарегистрирован')
  })

  it('пока запрос идёт, кнопка недоступна', () => {
    renderForm({ pending: true })

    expect(screen.getByRole('button', { name: 'Войти' })).toBeDisabled()
  })
})

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { login } from './api/authApi'
import { getToken, isSessionExpired, startSession } from './api/session'
import App from './App'
import { type FakeUser, installFakeApi } from './test/fakeApi'
import { makeNote } from './test/makeNote'
import { renderWithQueryClient } from './test/renderWithQueryClient'

const ALICE: FakeUser = {
  email: 'alice@example.com',
  password: 'alice-password-123',
  notes: [makeNote({ title: 'Секрет Алисы', tags: ['алиса'] }), makeNote({ title: 'План Алисы' })],
}
const BOB: FakeUser = {
  email: 'bob@example.com',
  password: 'bob-password-456',
  notes: [makeNote({ title: 'Список Боба', tags: ['боб'] })],
}

function renderApp(path = '/') {
  const user = userEvent.setup()
  renderWithQueryClient(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
  return user
}

async function logIn(user: ReturnType<typeof userEvent.setup>, { email, password }: FakeUser) {
  await screen.findByRole('heading', { name: 'Вход' })
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Пароль'), password)
  await user.click(screen.getByRole('button', { name: 'Войти' }))
}

/**
 * Следит, появлялся ли текст на странице хоть раз. Проверка идёт после каждой пачки
 * изменений DOM — так же часто, как браузер успевает отрисовать кадр.
 */
function watchForTexts(texts: string[]) {
  const seen = new Set<string>()
  const check = () => {
    const text = document.body.textContent ?? ''
    for (const candidate of texts) if (text.includes(candidate)) seen.add(candidate)
  }
  const observer = new MutationObserver(check)
  observer.observe(document.body, { childList: true, subtree: true, characterData: true })
  stopWatching.push(() => observer.disconnect())
  check()
  return {
    seen: () => {
      check()
      return [...seen]
    },
  }
}
const stopWatching: Array<() => void> = []
afterEach(() => {
  for (const stop of stopWatching.splice(0)) stop()
})

describe('App', () => {
  it('без токена доска недоступна: страница входа, запросов к запискам нет', async () => {
    const fake = installFakeApi([], { users: [ALICE] })

    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Вход' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Выйти' })).not.toBeInTheDocument()
    expect(fake.requests.map((request) => request.path)).toEqual([])
  })

  it('шапка называется NOTES TRACKER уже на странице входа', async () => {
    installFakeApi([], { users: [ALICE] })

    renderApp('/login')

    expect(await screen.findByRole('heading', { level: 1, name: 'NOTES TRACKER' })).toBeInTheDocument()
  })

  it('неизвестный адрес без токена тоже ведёт на вход', async () => {
    installFakeApi([], { users: [ALICE] })

    renderApp('/no-such-page')

    expect(await screen.findByRole('heading', { name: 'Вход' })).toBeInTheDocument()
  })

  it('вход открывает доску с записками пользователя и его email в шапке', async () => {
    installFakeApi([], { users: [ALICE, BOB] })
    const user = renderApp('/')

    await logIn(user, ALICE)

    const board = await screen.findByRole('list', { name: 'Записки' })
    expect(within(board).getAllByRole('article')).toHaveLength(2)
    expect(screen.getByText('Секрет Алисы')).toBeInTheDocument()
    expect(screen.queryByText('Список Боба')).not.toBeInTheDocument()
    expect(await screen.findByText(ALICE.email)).toBeInTheDocument()
  })

  it('неверный пароль: сообщение без подробностей, токена нет', async () => {
    installFakeApi([], { users: [ALICE] })
    const user = renderApp('/')

    await logIn(user, { ...ALICE, password: 'wrong-password' })

    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный email или пароль')
    expect(screen.getByRole('heading', { name: 'Вход' })).toBeInTheDocument()
    expect(getToken()).toBeNull()
  })

  it('«Выйти» стирает токен и ведёт на вход; следующий пользователь не видит ни кадра от прежнего', async () => {
    const fake = installFakeApi([], { users: [ALICE, BOB] })
    const user = renderApp('/')
    await logIn(user, ALICE)
    await screen.findByText('Секрет Алисы')
    await screen.findByText(ALICE.email)

    await user.click(screen.getByRole('button', { name: 'Выйти' }))

    expect(await screen.findByRole('heading', { name: 'Вход' })).toBeInTheDocument()
    expect(getToken()).toBeNull()
    expect(isSessionExpired()).toBe(false)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    // Записки Боба задерживаются: пока их нет, на экране не должно быть ничего от Алисы.
    const alice = watchForTexts(['Секрет Алисы', 'План Алисы', 'алиса', ALICE.email])
    const bobNotes = fake.hold('GET', '/api/notes')
    await logIn(user, BOB)

    expect(await screen.findByText('Загрузка записок…')).toBeInTheDocument()
    expect(alice.seen()).toEqual([])

    bobNotes.release()
    expect(await screen.findByText('Список Боба')).toBeInTheDocument()
    expect(await screen.findByText(BOB.email)).toBeInTheDocument()
    expect(alice.seen()).toEqual([])
  })

  it('сервер отверг токен: возврат на вход с сообщением «Сессия истекла»; новый вход его снимает', async () => {
    installFakeApi([], { users: [ALICE] })
    startSession('token-that-expired')
    const user = renderApp('/')

    expect(await screen.findByText('Сессия истекла, войдите снова')).toHaveRole('status')
    expect(screen.getByRole('heading', { name: 'Вход' })).toBeInTheDocument()
    expect(getToken()).toBeNull()

    await logIn(user, ALICE)

    expect(await screen.findByText('Секрет Алисы')).toBeInTheDocument()
    expect(screen.queryByText('Сессия истекла, войдите снова')).not.toBeInTheDocument()
  })

  it('токен истёк во время работы: следующий запрос уводит на вход', async () => {
    const fake = installFakeApi([], { users: [ALICE] })
    const user = renderApp('/')
    await logIn(user, ALICE)
    await screen.findByText('Секрет Алисы')

    fake.expireTokens()
    await user.click(screen.getByRole('button', { name: 'алиса' }))

    expect(await screen.findByText('Сессия истекла, войдите снова')).toBeInTheDocument()
    expect(screen.queryByText('Секрет Алисы')).not.toBeInTheDocument()
  })

  it('регистрация сразу входит и открывает пустую доску', async () => {
    const fake = installFakeApi([], { users: [ALICE] })
    const user = renderApp('/')
    await screen.findByRole('heading', { name: 'Вход' })

    await user.click(screen.getByRole('link', { name: 'Зарегистрироваться' }))
    await user.type(await screen.findByLabelText('Email'), 'carol@example.com')
    await user.type(screen.getByLabelText('Пароль'), 'carol-password-789')
    await user.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))

    expect(await screen.findByRole('button', { name: 'Новая записка' })).toBeInTheDocument()
    expect(await screen.findByText('carol@example.com')).toBeInTheDocument()
    expect(screen.queryByText('Секрет Алисы')).not.toBeInTheDocument()
    const auth = fake.requests.filter((request) => request.path.startsWith('/api/auth/'))
    expect(auth.map((request) => request.path)).toEqual(['/api/auth/register', '/api/auth/login'])
  })

  it('регистрация на занятый email — ошибка у поля, вход не выполняется', async () => {
    installFakeApi([], { users: [ALICE] })
    const user = renderApp('/register')

    await user.type(await screen.findByLabelText('Email'), ALICE.email)
    await user.type(screen.getByLabelText('Пароль'), 'some-other-password')
    await user.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))

    expect(await screen.findByText('Этот email уже зарегистрирован')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Этот email уже зарегистрирован')
    expect(getToken()).toBeNull()
  })

  it('с действующим токеном страница входа сразу ведёт на доску', async () => {
    installFakeApi([], { users: [ALICE] })
    startSession(await login(ALICE.email, ALICE.password))

    renderApp('/login')

    expect(await screen.findByText('Секрет Алисы')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Вход' })).not.toBeInTheDocument()
  })
})

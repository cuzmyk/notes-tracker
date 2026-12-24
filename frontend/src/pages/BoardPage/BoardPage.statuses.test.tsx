import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { type FakeApi, installFakeApi } from '../../test/fakeApi'
import { makeNote } from '../../test/makeNote'
import { renderWithQueryClient } from '../../test/renderWithQueryClient'
import { BoardPage } from './BoardPage'

// Колонки, перевод по статусам и панель прогресса (docs/spec.md, docs/adr/0005)
// на настоящих notesApi и TanStack Query; сервер — поддельный fetch в памяти.

const call = makeNote({ title: 'Созвон', tags: ['работа'], status: 'todo', position: 1024 })
const report = makeNote({ title: 'Отчёт', tags: ['работа'], status: 'todo', position: 2048 })
const review = makeNote({ title: 'Ревью', tags: ['работа'], status: 'review', position: 1536 })
const groceries = makeNote({ title: 'Продукты', tags: ['дом'], status: 'done', position: 4096 })

const column = (name: string) => screen.getByRole('region', { name })
const cardsIn = (name: string) =>
  within(column(name))
    .queryAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
const moves = (api: FakeApi) => api.requests.filter((request) => request.path.endsWith('/move'))

async function renderBoard() {
  const user = userEvent.setup()
  renderWithQueryClient(<BoardPage />)
  await screen.findByRole('list', { name: 'Записки' })
  await screen.findByRole('group', { name: 'Фильтр по тегам' })
  return user
}

async function chooseStatus(user: ReturnType<typeof userEvent.setup>, title: string, status: string) {
  await user.click(screen.getByRole('button', { name: title }))
  await user.selectOptions(screen.getByRole('combobox', { name: 'Статус' }), status)
}

describe('BoardPage: статусы', () => {
  let api: FakeApi

  beforeEach(() => {
    api = installFakeApi([call, report, review, groceries])
  })

  it('карточки стоят в колонках своих статусов', async () => {
    await renderBoard()

    expect(cardsIn('К работе')).toEqual(['Созвон', 'Отчёт'])
    expect(cardsIn('В работе')).toEqual([])
    expect(cardsIn('На проверке')).toEqual(['Ревью'])
    expect(cardsIn('Готово')).toEqual(['Продукты'])
  })

  it('«+ Добавить» в колонке → «Сохранить»: записка первая в этой колонке', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Добавить записку в «На проверке»' }))
    const panel = screen.getByRole('complementary', { name: 'Новая записка' })
    expect(within(panel).getByText('Колонка: На проверке')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Заголовок' }), 'Макет')
    await user.click(screen.getByRole('button', { name: 'Сохранить' }))

    await screen.findByRole('complementary', { name: 'Макет' })
    expect(cardsIn('На проверке')).toEqual(['Макет', 'Ревью'])
    expect(api.requests.find((request) => request.method === 'POST')?.body).toMatchObject({
      title: 'Макет',
      status: 'review',
    })
  })

  it('«Новая записка» над доской создаёт записку в «К работе»', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Новая записка' }))
    expect(screen.getByText('Колонка: К работе')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Заголовок' }), 'Билеты')
    await user.click(screen.getByRole('button', { name: 'Сохранить' }))

    await screen.findByRole('complementary', { name: 'Билеты' })
    expect(cardsIn('К работе')).toEqual(['Билеты', 'Созвон', 'Отчёт'])
  })

  it('выбор статуса в просмотре переводит записку первой в новую колонку', async () => {
    const user = await renderBoard()

    await chooseStatus(user, 'Отчёт', 'На проверке')

    expect(cardsIn('На проверке')).toEqual(['Отчёт', 'Ревью'])
    expect(cardsIn('К работе')).toEqual(['Созвон'])
    expect(screen.getByRole('combobox', { name: 'Статус' })).toHaveDisplayValue('На проверке')
    expect(moves(api).map((request) => request.body)).toEqual([
      { status: 'review', prevId: null, nextId: review.id },
    ])
    expect(api.notes().find((note) => note.id === report.id)?.status).toBe('review')
  })

  it('при активном фильтре статус меняется, соседи — из полного списка', async () => {
    const user = await renderBoard()
    await user.click(
      within(screen.getByRole('group', { name: 'Фильтр по тегам' })).getByRole('button', { name: 'дом' }),
    )
    await screen.findByText('Сбросьте фильтр, чтобы менять порядок')

    await chooseStatus(user, 'Продукты', 'На проверке')

    // «Ревью» скрыта фильтром, но в колонке «На проверке» она первая.
    expect(moves(api).map((request) => request.body)).toEqual([
      { status: 'review', prevId: null, nextId: review.id },
    ])
    expect(await within(column('На проверке')).findByRole('heading', { name: 'Продукты' })).toBeInTheDocument()
    expect(cardsIn('Готово')).toEqual([])
  })

  it('ошибка сервера при смене статуса — сообщение, записка в прежней колонке', async () => {
    api.respondOnce('POST', /\/move$/, () => new Response(null, { status: 500 }))
    const user = await renderBoard()

    await chooseStatus(user, 'Отчёт', 'Готово')

    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось сменить статус')
    expect(cardsIn('К работе')).toEqual(['Созвон', 'Отчёт'])
    expect(cardsIn('Готово')).toEqual(['Продукты'])
  })

  it('панель «Прогресс» считает «Готово» по тегам и следит за сменой статуса', async () => {
    const user = await renderBoard()
    const progress = () => screen.getByRole('region', { name: 'Прогресс' })

    expect(within(progress()).getByRole('progressbar', { name: 'дом: готово 1 из 1' })).toBeInTheDocument()
    expect(within(progress()).getByRole('progressbar', { name: 'работа: готово 0 из 3' })).toBeInTheDocument()

    await chooseStatus(user, 'Созвон', 'Готово')

    expect(within(progress()).getByRole('progressbar', { name: 'работа: готово 1 из 3' })).toBeInTheDocument()
  })

  it('фильтр на панель «Прогресс» не влияет', async () => {
    const user = await renderBoard()

    await user.click(
      within(screen.getByRole('group', { name: 'Фильтр по тегам' })).getByRole('button', { name: 'дом' }),
    )
    await screen.findByText('Сбросьте фильтр, чтобы менять порядок')

    const progress = screen.getByRole('region', { name: 'Прогресс' })
    expect(within(progress).getByRole('progressbar', { name: 'работа: готово 0 из 3' })).toBeInTheDocument()
  })
})

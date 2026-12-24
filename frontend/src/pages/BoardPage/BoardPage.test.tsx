import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { installFakeApi } from '../../test/fakeApi'
import { makeNote } from '../../test/makeNote'
import { renderWithQueryClient } from '../../test/renderWithQueryClient'
import { BoardPage } from './BoardPage'

const notes = [
  makeNote({ title: 'Созвон', tags: ['работа', 'срочно'] }),
  makeNote({ title: 'Продукты', tags: ['покупки'] }),
  makeNote({ title: 'Отчёт', tags: ['работа'] }),
  makeNote({ title: 'Врач', tags: ['срочно'] }),
  makeNote({ title: 'Без тегов', tags: [] }),
]

const visibleTitles = () =>
  within(screen.getByRole('list', { name: 'Записки' }))
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
const tagButton = (name: string) =>
  within(screen.getByRole('group', { name: 'Фильтр по тегам' })).getByRole('button', { name })

async function renderLoaded() {
  const api = installFakeApi(notes)
  const user = userEvent.setup()
  renderWithQueryClient(<BoardPage />)
  await screen.findByRole('list', { name: 'Записки' })
  await screen.findByRole('group', { name: 'Фильтр по тегам' })
  return { api, user }
}

describe('BoardPage', () => {
  it('показывает все записки после загрузки', async () => {
    await renderLoaded()

    expect(visibleTitles()).toEqual(['Созвон', 'Продукты', 'Отчёт', 'Врач', 'Без тегов'])
  })

  it('пока данные грузятся, показывает состояние загрузки', () => {
    const api = installFakeApi(notes)
    api.hold('GET', '/api/notes')

    renderWithQueryClient(<BoardPage />)

    expect(screen.getByRole('status')).toHaveTextContent('Загрузка записок…')
  })

  it('при ошибке загрузки показывает сообщение', async () => {
    const api = installFakeApi(notes)
    api.respondOnce('GET', '/api/notes', () => new Response(null, { status: 500 }))

    renderWithQueryClient(<BoardPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить записки')
  })

  it('выбор одного тега запрашивает с сервера только записки с ним', async () => {
    const { api, user } = await renderLoaded()

    await user.click(tagButton('работа'))

    await waitFor(() => expect(visibleTitles()).toEqual(['Созвон', 'Отчёт']))
    expect(api.fetch.mock.calls.map(([url]) => decodeURIComponent(String(url)))).toContain(
      '/api/notes?tags=работа',
    )
  })

  it('выбор двух тегов работает как «любой из выбранных»', async () => {
    const { user } = await renderLoaded()

    await user.click(tagButton('работа'))
    await user.click(tagButton('срочно'))

    await waitFor(() => expect(visibleTitles()).toEqual(['Созвон', 'Отчёт', 'Врач']))
  })

  it('повторное нажатие на тег снимает выбор', async () => {
    const { user } = await renderLoaded()

    await user.click(tagButton('покупки'))
    await waitFor(() => expect(visibleTitles()).toEqual(['Продукты']))
    await user.click(tagButton('покупки'))

    await waitFor(() => expect(visibleTitles()).toHaveLength(5))
  })

  it('«Сбросить» возвращает все записки и прячется', async () => {
    const { user } = await renderLoaded()
    await user.click(tagButton('покупки'))
    await waitFor(() => expect(visibleTitles()).toEqual(['Продукты']))

    await user.click(tagButton('Сбросить'))

    await waitFor(() => expect(visibleTitles()).toHaveLength(5))
    expect(screen.queryByRole('button', { name: 'Сбросить' })).not.toBeInTheDocument()
  })

  it('без записок — четыре колонки с «Пусто», без отдельной надписи', async () => {
    installFakeApi([])

    renderWithQueryClient(<BoardPage />)

    expect(await screen.findAllByText('Пусто')).toHaveLength(4)
    expect(screen.queryByText('Записок пока нет')).not.toBeInTheDocument()
  })
})

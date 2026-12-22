import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listNotes } from '../../api/notesApi'
import { makeNote } from '../../test/makeNote'
import { BoardPage } from './BoardPage'

vi.mock('../../api/notesApi', () => ({ listNotes: vi.fn() }))
const listNotesMock = vi.mocked(listNotes)

const notes = [
  makeNote({ title: 'Созвон', tags: ['работа', 'срочно'] }),
  makeNote({ title: 'Продукты', tags: ['покупки'] }),
  makeNote({ title: 'Отчёт', tags: ['работа'] }),
  makeNote({ title: 'Врач', tags: ['срочно'] }),
  makeNote({ title: 'Без тегов', tags: [] }),
]

const visibleTitles = () =>
  screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)

async function renderLoaded() {
  render(<BoardPage />)
  await screen.findByRole('list', { name: 'Записки' })
}

describe('BoardPage', () => {
  beforeEach(() => {
    listNotesMock.mockReset()
    listNotesMock.mockResolvedValue(notes)
  })

  it('показывает все записки после загрузки', async () => {
    await renderLoaded()

    expect(visibleTitles()).toEqual(['Созвон', 'Продукты', 'Отчёт', 'Врач', 'Без тегов'])
  })

  it('пока данные грузятся, показывает состояние загрузки', () => {
    listNotesMock.mockReturnValue(new Promise(() => {}))

    render(<BoardPage />)

    expect(screen.getByRole('status')).toHaveTextContent('Загрузка записок…')
  })

  it('при ошибке загрузки показывает сообщение', async () => {
    listNotesMock.mockRejectedValue(new Error('сбой'))

    render(<BoardPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить записки')
  })

  it('выбор одного тега оставляет только записки с ним', async () => {
    await renderLoaded()

    await userEvent.click(screen.getByRole('button', { name: 'работа' }))

    expect(visibleTitles()).toEqual(['Созвон', 'Отчёт'])
  })

  it('выбор двух тегов работает как «любой из выбранных»', async () => {
    await renderLoaded()

    await userEvent.click(screen.getByRole('button', { name: 'работа' }))
    await userEvent.click(screen.getByRole('button', { name: 'срочно' }))

    expect(visibleTitles()).toEqual(['Созвон', 'Отчёт', 'Врач'])
  })

  it('повторное нажатие на тег снимает выбор', async () => {
    await renderLoaded()

    await userEvent.click(screen.getByRole('button', { name: 'покупки' }))
    await userEvent.click(screen.getByRole('button', { name: 'покупки' }))

    expect(visibleTitles()).toHaveLength(5)
  })

  it('«Сбросить» возвращает все записки и прячется', async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'покупки' }))
    expect(visibleTitles()).toEqual(['Продукты'])

    await userEvent.click(screen.getByRole('button', { name: 'Сбросить' }))

    expect(visibleTitles()).toHaveLength(5)
    expect(screen.queryByRole('button', { name: 'Сбросить' })).not.toBeInTheDocument()
  })

  it('без записок показывает «Записок пока нет»', async () => {
    listNotesMock.mockResolvedValue([])

    render(<BoardPage />)

    expect(await screen.findByText('Записок пока нет')).toBeInTheDocument()
  })
})

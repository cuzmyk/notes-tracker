import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { makeNote } from '../../test/makeNote'
import { NoteBoard } from './NoteBoard'

const columnTitles = () =>
  screen.getAllByRole('region').map((column) => ({
    column: within(column).getByRole('heading', { level: 2 }).textContent,
    cards: within(column)
      .queryAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent),
  }))

describe('NoteBoard', () => {
  it('четыре колонки по статусам, карточки в своей колонке в переданном порядке', () => {
    const notes = [
      makeNote({ title: 'Первая', status: 'todo' }),
      makeNote({ title: 'Готовая', status: 'done' }),
      makeNote({ title: 'Вторая', status: 'todo' }),
    ]

    render(<NoteBoard notes={notes} hasActiveFilter={false} onResetFilter={vi.fn()} />)

    expect(screen.getAllByRole('article')).toHaveLength(3)
    expect(columnTitles()).toEqual([
      { column: 'К работе', cards: ['Первая', 'Вторая'] },
      { column: 'В работе', cards: [] },
      { column: 'На проверке', cards: [] },
      { column: 'Готово', cards: ['Готовая'] },
    ])
  })

  it('в заголовке колонки — число карточек, пустая колонка показывает «Пусто»', () => {
    const notes = [makeNote({ status: 'review' }), makeNote({ status: 'review' })]

    render(<NoteBoard notes={notes} hasActiveFilter={false} onResetFilter={vi.fn()} />)

    const review = screen.getByRole('region', { name: 'На проверке' })
    expect(within(review).getByText('2')).toBeInTheDocument()
    expect(within(review).queryByText('Пусто')).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Готово' })).getByText('Пусто')).toBeInTheDocument()
  })

  it('«+ Добавить» в колонке создаёт записку с её статусом', async () => {
    const onAddNote = vi.fn()
    render(<NoteBoard notes={[]} hasActiveFilter={false} onResetFilter={vi.fn()} onAddNote={onAddNote} />)

    await userEvent.click(screen.getByRole('button', { name: 'Добавить записку в «В работе»' }))

    expect(onAddNote).toHaveBeenCalledExactlyOnceWith('in_progress')
  })

  it('когда переставлять нельзя, у карточек нет ручек и лишних кнопок, после включения появляются только ручки', async () => {
    const notes = [makeNote({ title: 'Первая' }), makeNote({ title: 'Вторая' })]
    const props = { notes, hasActiveFilter: true, onResetFilter: vi.fn(), onOpenNote: vi.fn() }
    const buttonNames = async () => {
      // dnd-kit расставляет атрибуты доступности в следующем кадре
      await new Promise((resolve) => requestAnimationFrame(resolve))
      return screen.getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent)
    }

    const { rerender } = render(<NoteBoard {...props} canReorder={false} />)
    expect(await buttonNames()).toEqual(['Первая', 'Вторая'])

    rerender(<NoteBoard {...props} canReorder />)
    expect(await buttonNames()).toEqual(['Первая', 'Переместить «Первая»', 'Вторая', 'Переместить «Вторая»'])
  })

  it('без записок и без фильтра — пустые колонки, отдельной надписи над ними нет', () => {
    render(<NoteBoard notes={[]} hasActiveFilter={false} onResetFilter={vi.fn()} />)

    expect(screen.queryByText('Записок пока нет')).not.toBeInTheDocument()
    expect(screen.getAllByRole('region')).toHaveLength(4)
    expect(screen.getAllByText('Пусто')).toHaveLength(4)
  })

  it('при пустом результате фильтра — сообщение и кнопка сброса вместо колонок', async () => {
    const onResetFilter = vi.fn()
    render(<NoteBoard notes={[]} hasActiveFilter onResetFilter={onResetFilter} />)

    expect(screen.getByText('По выбранным тегам ничего нет')).toBeInTheDocument()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Сбросить фильтр' }))

    expect(onResetFilter).toHaveBeenCalledOnce()
  })
})

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { makeNote } from '../../test/makeNote'
import { NoteBoard } from './NoteBoard'

describe('NoteBoard', () => {
  it('показывает карточку на каждую записку в переданном порядке', () => {
    const notes = [makeNote({ title: 'Первая' }), makeNote({ title: 'Вторая' })]

    render(<NoteBoard notes={notes} hasActiveFilter={false} onResetFilter={vi.fn()} />)

    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Первая',
      'Вторая',
    ])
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

  it('без записок и без фильтра показывает «Записок пока нет»', () => {
    render(<NoteBoard notes={[]} hasActiveFilter={false} onResetFilter={vi.fn()} />)

    expect(screen.getByText('Записок пока нет')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('при пустом результате фильтра показывает сообщение и кнопку сброса', async () => {
    const onResetFilter = vi.fn()
    render(<NoteBoard notes={[]} hasActiveFilter onResetFilter={onResetFilter} />)

    expect(screen.getByText('По выбранным тегам ничего нет')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Сбросить фильтр' }))

    expect(onResetFilter).toHaveBeenCalledOnce()
  })
})

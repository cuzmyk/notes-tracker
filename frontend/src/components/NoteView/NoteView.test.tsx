import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { makeNote } from '../../test/makeNote'
import { NoteView } from './NoteView'

describe('NoteView', () => {
  it('показывает полный текст, теги и даты создания и изменения', () => {
    const body = 'Первый абзац.\n\nВторой абзац, который на карточке был бы обрезан.'
    const note = makeNote({
      body,
      tags: ['работа'],
      createdAt: '2026-10-01T12:00:00Z',
      updatedAt: '2026-10-25T12:00:00Z',
    })

    render(<NoteView note={note} onEdit={vi.fn()} onDelete={vi.fn()} onStatusChange={vi.fn()} />)

    // Testing Library схлопывает пробелы и переводы строк в тексте узла.
    expect(screen.getByText(body.replace(/\s+/g, ' '))).toBeInTheDocument()
    expect(screen.getByRole('listitem')).toHaveTextContent('работа')
    expect(screen.getByText('1 окт. 2026 г.')).toBeInTheDocument()
    expect(screen.getByText('25 окт. 2026 г.')).toBeInTheDocument()
  })

  it('кнопки «Редактировать» и «Удалить» вызывают обработчики', async () => {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    render(<NoteView note={makeNote()} onEdit={onEdit} onDelete={onDelete} onStatusChange={vi.fn()} />)

    await userEvent.click(screen.getByRole('button', { name: 'Редактировать' }))
    await userEvent.click(screen.getByRole('button', { name: 'Удалить' }))

    expect(onEdit).toHaveBeenCalledOnce()
    expect(onDelete).toHaveBeenCalledOnce()
  })

  it('список «Статус» показывает текущий статус и сообщает о выборе другого', async () => {
    const onStatusChange = vi.fn()
    render(
      <NoteView
        note={makeNote({ status: 'in_progress' })}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onStatusChange={onStatusChange}
      />,
    )
    const select = screen.getByRole('combobox', { name: 'Статус' })

    expect(select).toHaveDisplayValue('В работе')
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'К работе',
      'В работе',
      'На проверке',
      'Готово',
    ])

    await userEvent.selectOptions(select, 'Готово')

    expect(onStatusChange).toHaveBeenCalledExactlyOnceWith('done')
  })
})
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { emptyDraft, type NoteDraft } from '../../features/noteDraft'
import { NoteForm } from './NoteForm'

// Форма управляемая: черновик хранит родитель.
function Harness({
  initial = emptyDraft,
  onSubmit = vi.fn(),
  onCancel = vi.fn(),
}: {
  initial?: NoteDraft
  onSubmit?: (draft: NoteDraft) => void
  onCancel?: () => void
}) {
  const [draft, setDraft] = useState(initial)
  return <NoteForm draft={draft} onChange={setDraft} onSubmit={onSubmit} onCancel={onCancel} />
}

const title = () => screen.getByRole('textbox', { name: 'Заголовок' })
const tagsInput = () => screen.getByRole('textbox', { name: 'Теги' })
const selectedTags = () =>
  screen.queryAllByRole('listitem').map((item) => item.textContent?.replace('×', ''))

describe('NoteForm', () => {
  it('не показывает ошибку, пока пользователь не ушёл с поля', async () => {
    render(<Harness />)

    await userEvent.click(title())
    expect(screen.queryByText('Введите заголовок')).not.toBeInTheDocument()

    await userEvent.tab()
    expect(screen.getByText('Введите заголовок')).toBeInTheDocument()
    expect(title()).toHaveAttribute('aria-invalid', 'true')
  })

  it('при попытке сохранить показывает ошибки и не отправляет форму', async () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} />)

    await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

    expect(screen.getByText('Введите заголовок')).toBeInTheDocument()
    expect(title()).toHaveFocus()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('добавляет теги через запятую и Enter, приводит к нижнему регистру, убирает дубли', async () => {
    render(<Harness />)

    await userEvent.type(tagsInput(), 'Работа, срочно,')
    await userEvent.type(tagsInput(), 'РАБОТА{Enter}')
    await userEvent.type(tagsInput(), 'дом{Enter}')

    expect(selectedTags()).toEqual(['работа', 'срочно', 'дом'])
    expect(tagsInput()).toHaveValue('')
  })

  it('после запятой оставляет в поле начатый тег без пробела впереди', async () => {
    render(<Harness />)

    await userEvent.type(tagsInput(), 'демо, ур')

    expect(selectedTags()).toEqual(['демо'])
    expect(tagsInput()).toHaveValue('ур')
  })

  it('удаляет тег кнопкой', async () => {
    render(<Harness initial={{ title: 'Т', body: '', tags: ['работа', 'дом'] }} />)

    await userEvent.click(screen.getByRole('button', { name: 'Удалить тег «работа»' }))

    expect(selectedTags()).toEqual(['дом'])
  })

  it('показывает ошибку для тега длиннее 30 символов', async () => {
    render(<Harness />)

    await userEvent.type(tagsInput(), `${'т'.repeat(31)}{Enter}`)
    await userEvent.tab()

    expect(screen.getByText(`Тег «${'т'.repeat(31)}» длиннее 30 символов`)).toBeInTheDocument()
  })

  it('отправляет черновик, включая недописанный тег из поля ввода', async () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} />)

    await userEvent.type(title(), 'Созвон')
    await userEvent.type(screen.getByRole('textbox', { name: 'Текст' }), 'Уточнить сроки')
    await userEvent.type(tagsInput(), 'работа, Срочно')
    await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Созвон',
      body: 'Уточнить сроки',
      tags: ['работа', 'срочно'],
    })
  })

  it('показывает ошибки сервера у полей и ставит фокус на первое из них', () => {
    render(
      <NoteForm
        draft={{ title: 'Т', body: '', tags: [] }}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        fieldErrors={{ body: 'Сервер не принял это значение', tags: 'Не больше 10 тегов' }}
      />,
    )

    const body = screen.getByRole('textbox', { name: 'Текст' })
    expect(body).toHaveAccessibleDescription('Сервер не принял это значение')
    expect(body).toHaveFocus()
    expect(tagsInput()).toHaveAttribute('aria-invalid', 'true')
    expect(title()).toHaveAttribute('aria-invalid', 'false')
  })

  it('«Отмена» вызывает обработчик', async () => {
    const onCancel = vi.fn()
    render(<Harness onCancel={onCancel} />)

    await userEvent.click(screen.getByRole('button', { name: 'Отмена' }))

    expect(onCancel).toHaveBeenCalledOnce()
  })
})

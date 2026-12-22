import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Sidebar } from './Sidebar'

describe('Sidebar', () => {
  it('показывает заголовок, содержимое и закрывается кнопкой «Закрыть»', async () => {
    const onClose = vi.fn()
    render(
      <Sidebar heading="Созвон" focusKey="view:a" onClose={onClose}>
        <p>Содержимое</p>
      </Sidebar>,
    )

    expect(screen.getByRole('complementary', { name: 'Созвон' })).toBeInTheDocument()
    expect(screen.getByText('Содержимое')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Закрыть' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('при открытии переводит фокус на заголовок', () => {
    render(
      <Sidebar heading="Созвон" focusKey="view:a" onClose={vi.fn()}>
        <p>Содержимое</p>
      </Sidebar>,
    )

    expect(screen.getByRole('heading', { name: 'Созвон' })).toHaveFocus()
  })

  it('если есть поле с data-autofocus, фокус на нём', () => {
    render(
      <Sidebar heading="Новая записка" focusKey="create" onClose={vi.fn()}>
        <input aria-label="Заголовок" data-autofocus />
      </Sidebar>,
    )

    expect(screen.getByRole('textbox', { name: 'Заголовок' })).toHaveFocus()
  })
})

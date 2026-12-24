import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { EmptyState } from './EmptyState'

describe('EmptyState', () => {
  it('показывает сообщение без кнопки, если действия нет', () => {
    render(<EmptyState message="По выбранным тегам ничего нет" />)

    expect(screen.getByText('По выбранным тегам ничего нет')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('показывает кнопку действия и вызывает её обработчик', async () => {
    const onClick = vi.fn()
    render(<EmptyState message="Пусто" action={{ label: 'Сбросить фильтр', onClick }} />)

    await userEvent.click(screen.getByRole('button', { name: 'Сбросить фильтр' }))

    expect(onClick).toHaveBeenCalledOnce()
  })
})

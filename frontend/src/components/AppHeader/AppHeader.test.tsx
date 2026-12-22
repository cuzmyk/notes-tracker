import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AppHeader } from './AppHeader'

describe('AppHeader', () => {
  it('показывает переданный заголовок как заголовок первого уровня', () => {
    render(<AppHeader title="Трекер записок" />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Трекер записок' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Выйти' })).not.toBeInTheDocument()
  })

  it('с onLogout показывает email и кнопку «Выйти»', async () => {
    const onLogout = vi.fn()
    render(<AppHeader title="Трекер записок" userEmail="alice@example.com" onLogout={onLogout} />)

    expect(screen.getByText('alice@example.com')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Выйти' }))
    expect(onLogout).toHaveBeenCalledOnce()
  })
})

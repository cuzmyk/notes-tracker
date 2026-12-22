import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('показывает заголовок «Трекер записок» и 20 записок из моков', async () => {
    render(<App />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Трекер записок' }),
    ).toBeInTheDocument()
    const board = await screen.findByRole('list', { name: 'Записки' })
    expect(within(board).getAllByRole('article')).toHaveLength(20)
  })
})

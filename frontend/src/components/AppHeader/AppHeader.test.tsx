import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AppHeader } from './AppHeader'

describe('AppHeader', () => {
  it('показывает переданный заголовок как заголовок первого уровня', () => {
    render(<AppHeader title="Трекер записок" />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Трекер записок' }),
    ).toBeInTheDocument()
  })
})

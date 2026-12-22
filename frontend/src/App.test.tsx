import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'
import { installFakeApi } from './test/fakeApi'
import { makeNote } from './test/makeNote'
import { renderWithQueryClient } from './test/renderWithQueryClient'

describe('App', () => {
  it('показывает заголовок «Трекер записок» и записки из API', async () => {
    installFakeApi([makeNote(), makeNote(), makeNote()])

    renderWithQueryClient(<App />)

    expect(screen.getByRole('heading', { level: 1, name: 'Трекер записок' })).toBeInTheDocument()
    const board = await screen.findByRole('list', { name: 'Записки' })
    expect(within(board).getAllByRole('article')).toHaveLength(3)
  })
})

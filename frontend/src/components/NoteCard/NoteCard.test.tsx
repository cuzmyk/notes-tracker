import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeNote } from '../../test/makeNote'
import { NoteCard } from './NoteCard'

describe('NoteCard', () => {
  it('показывает заголовок, текст, теги и дату изменения', () => {
    const note = makeNote({
      title: 'Созвон с заказчиком',
      body: 'Уточнить сроки',
      tags: ['работа', 'срочно'],
      updatedAt: '2026-10-25T12:00:00Z',
    })

    render(<NoteCard note={note} />)

    const card = screen.getByRole('article', { name: 'Созвон с заказчиком' })
    expect(within(card).getByText('Уточнить сроки')).toBeInTheDocument()
    const tags = within(card).getByRole('list', { name: 'Теги' })
    expect(within(tags).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'работа',
      'срочно',
    ])
    expect(within(card).getByText('25 окт. 2026 г.')).toBeInTheDocument()
  })

  it('без тегов не показывает список тегов', () => {
    render(<NoteCard note={makeNote({ tags: [] })} />)

    expect(screen.queryByRole('list', { name: 'Теги' })).not.toBeInTheDocument()
  })
})

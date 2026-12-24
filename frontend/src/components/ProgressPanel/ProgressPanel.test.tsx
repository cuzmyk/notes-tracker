import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProgressPanel } from './ProgressPanel'

describe('ProgressPanel', () => {
  it('по каждому тегу — «готово из всех» числом и полоской', () => {
    render(
      <ProgressPanel
        items={[
          { tag: 'дом', done: 1, total: 4 },
          { tag: 'работа', done: 3, total: 3 },
        ]}
      />,
    )
    const panel = screen.getByRole('region', { name: 'Прогресс' })

    expect(within(panel).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'дом1/4',
      'работа3/3',
    ])
    const bar = within(panel).getByRole('progressbar', { name: 'дом: готово 1 из 4' })
    expect(bar).toHaveAttribute('aria-valuenow', '1')
    expect(bar).toHaveAttribute('aria-valuemax', '4')
  })

  it('без тегов — «Тегов пока нет»', () => {
    render(<ProgressPanel items={[]} />)

    expect(screen.getByText('Тегов пока нет')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })
})

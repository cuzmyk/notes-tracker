import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TagFilter } from './TagFilter'

describe('TagFilter', () => {
  it('отмечает выбранные теги и сообщает о нажатии', async () => {
    const onToggle = vi.fn()
    render(
      <TagFilter
        tags={['дом', 'работа']}
        selectedTags={['работа']}
        onToggle={onToggle}
        onReset={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: 'работа' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'дом' })).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(screen.getByRole('button', { name: 'дом' }))
    expect(onToggle).toHaveBeenCalledWith('дом')
  })

  it('показывает «Сбросить» только когда выбран хотя бы один тег', async () => {
    const onReset = vi.fn()
    const { rerender } = render(
      <TagFilter tags={['дом']} selectedTags={[]} onToggle={vi.fn()} onReset={onReset} />,
    )
    expect(screen.queryByRole('button', { name: 'Сбросить' })).not.toBeInTheDocument()

    rerender(<TagFilter tags={['дом']} selectedTags={['дом']} onToggle={vi.fn()} onReset={onReset} />)
    await userEvent.click(screen.getByRole('button', { name: 'Сбросить' }))
    expect(onReset).toHaveBeenCalledOnce()
  })

  it('без тегов ничего не показывает', () => {
    render(<TagFilter tags={[]} selectedTags={[]} onToggle={vi.fn()} onReset={vi.fn()} />)

    expect(screen.queryByRole('group', { name: 'Фильтр по тегам' })).not.toBeInTheDocument()
  })
})

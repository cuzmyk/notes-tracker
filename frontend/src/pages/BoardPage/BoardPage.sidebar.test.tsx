import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Note } from '../../api/notesApi'
import { type FakeApi, installFakeApi, validationError } from '../../test/fakeApi'
import { renderWithQueryClient } from '../../test/renderWithQueryClient'
import { BoardPage } from './BoardPage'

// Сайдбар на настоящих notesApi и TanStack Query; сервер — поддельный fetch в памяти.

function note(id: string, position: number, title: string, overrides: Partial<Note> = {}): Note {
  return {
    id,
    title,
    body: `Текст записки «${title}»`,
    tags: [],
    status: 'todo',
    position,
    createdAt: '2026-10-01T12:00:00Z',
    updatedAt: '2026-10-25T12:00:00Z',
    ...overrides,
  }
}

const seed = [
  note('00000000-0000-4000-8000-000000000001', 1024, 'Созвон', { tags: ['работа'] }),
  note('00000000-0000-4000-8000-000000000002', 2048, 'Продукты', { tags: ['покупки'] }),
  note('00000000-0000-4000-8000-000000000003', 3072, 'Отчёт', { tags: ['работа'] }),
]

const sidebar = () => screen.queryByRole('complementary')
const cardTitles = () =>
  within(screen.getByRole('list', { name: 'Записки' }))
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
const field = (name: string) => screen.getByRole('textbox', { name })

async function renderBoard() {
  const user = userEvent.setup()
  renderWithQueryClient(<BoardPage />)
  await screen.findByRole('list', { name: 'Записки' })
  await screen.findByRole('group', { name: 'Фильтр по тегам' })
  return user
}

describe('BoardPage: сайдбар', () => {
  let confirmSpy: ReturnType<typeof vi.spyOn>
  let api: FakeApi

  beforeEach(() => {
    api = installFakeApi(seed)
    confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  afterEach(() => {
    confirmSpy.mockRestore()
  })

  it('клик по карточке открывает просмотр: полный текст и даты', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Созвон' }))

    const panel = screen.getByRole('complementary', { name: 'Созвон' })
    expect(within(panel).getByText('Текст записки «Созвон»')).toBeInTheDocument()
    expect(within(panel).getByText('1 окт. 2026 г.')).toBeInTheDocument()
    expect(within(panel).getByText('25 окт. 2026 г.')).toBeInTheDocument()
  })

  it('Enter на карточке открывает просмотр', async () => {
    const user = await renderBoard()

    screen.getByRole('button', { name: 'Продукты' }).focus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('complementary', { name: 'Продукты' })).toBeInTheDocument()
  })

  it('«Новая записка» → «Сохранить»: карточка первая, сайдбар в просмотре', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Новая записка' }))
    expect(screen.getByRole('complementary', { name: 'Новая записка' })).toBeInTheDocument()
    await user.type(field('Заголовок'), 'Купить билеты')
    await user.type(field('Теги'), 'Отпуск{Enter}')
    await user.click(screen.getByRole('button', { name: 'Сохранить' }))

    expect(await screen.findByRole('complementary', { name: 'Купить билеты' })).toBeInTheDocument()
    expect(cardTitles()[0]).toBe('Купить билеты')
    expect(within(sidebar() as HTMLElement).getByText('отпуск')).toBeInTheDocument()
  })

  it('«Новая записка» → «Отмена» закрывает сайдбар', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Новая записка' }))
    await user.click(screen.getByRole('button', { name: 'Отмена' }))

    expect(sidebar()).not.toBeInTheDocument()
  })

  it('просмотр → «Редактировать» → «Сохранить»: просмотр и карточка с новым заголовком', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Созвон' }))
    await user.click(screen.getByRole('button', { name: 'Редактировать' }))
    expect(field('Заголовок')).toHaveValue('Созвон')
    await user.clear(field('Заголовок'))
    await user.type(field('Заголовок'), 'Созвон перенесён')
    await user.click(screen.getByRole('button', { name: 'Сохранить' }))

    const panel = await screen.findByRole('complementary', { name: 'Созвон перенесён' })
    expect(within(panel).getByRole('button', { name: 'Редактировать' })).toBeInTheDocument()
    expect(cardTitles()).toContain('Созвон перенесён')
  })

  it('правка → «Отмена» возвращает в просмотр без изменений', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Созвон' }))
    await user.click(screen.getByRole('button', { name: 'Редактировать' }))
    await user.click(screen.getByRole('button', { name: 'Отмена' }))

    expect(screen.getByRole('complementary', { name: 'Созвон' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Редактировать' })).toBeInTheDocument()
  })

  it('ошибка у поля после ухода с него', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Новая записка' }))
    await user.click(field('Заголовок'))
    await user.tab()

    expect(screen.getByText('Введите заголовок')).toBeInTheDocument()
  })

  it('удаление с подтверждением убирает карточку и закрывает сайдбар', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Продукты' }))
    await user.click(screen.getByRole('button', { name: 'Удалить' }))

    expect(confirmSpy).toHaveBeenCalledWith('Удалить записку „Продукты“?')
    await waitFor(() => expect(sidebar()).not.toBeInTheDocument())
    expect(cardTitles()).toEqual(['Созвон', 'Отчёт'])
    expect(api.notes().map((note) => note.title)).toEqual(['Созвон', 'Отчёт'])
  })

  it('отмена в подтверждении удаления ничего не удаляет', async () => {
    confirmSpy.mockReturnValue(false)
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Продукты' }))
    await user.click(screen.getByRole('button', { name: 'Удалить' }))

    expect(screen.getByRole('complementary', { name: 'Продукты' })).toBeInTheDocument()
    expect(cardTitles()).toEqual(['Созвон', 'Продукты', 'Отчёт'])
    expect(api.requests.some((request) => request.method === 'DELETE')).toBe(false)
  })

  it('Esc и «Закрыть» закрывают сайдбар', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Созвон' }))
    await user.keyboard('{Escape}')
    expect(sidebar()).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Созвон' }))
    await user.click(screen.getByRole('button', { name: 'Закрыть' }))
    expect(sidebar()).not.toBeInTheDocument()
  })

  it('после закрытия фокус возвращается на карточку, которая открыла сайдбар', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'Отчёт' }))
    await user.click(screen.getByRole('button', { name: 'Редактировать' }))
    await user.click(screen.getByRole('button', { name: 'Отмена' }))
    await user.keyboard('{Escape}')

    expect(screen.getByRole('button', { name: 'Отчёт' })).toHaveFocus()
  })

  describe('несохранённые изменения', () => {
    it('Esc спрашивает; «нет» оставляет форму, «да» закрывает', async () => {
      const user = await renderBoard()
      await user.click(screen.getByRole('button', { name: 'Новая записка' }))
      await user.type(field('Заголовок'), 'Черновик')

      confirmSpy.mockReturnValueOnce(false)
      await user.keyboard('{Escape}')
      expect(confirmSpy).toHaveBeenCalledWith('Есть несохранённые изменения. Выйти без сохранения?')
      expect(field('Заголовок')).toHaveValue('Черновик')

      await user.keyboard('{Escape}')
      expect(sidebar()).not.toBeInTheDocument()
    })

    it('клик по другой карточке во время правки сначала спрашивает', async () => {
      confirmSpy.mockReturnValue(false)
      const user = await renderBoard()
      await user.click(screen.getByRole('button', { name: 'Созвон' }))
      await user.click(screen.getByRole('button', { name: 'Редактировать' }))
      await user.type(field('Заголовок'), '!')

      await user.click(screen.getByRole('button', { name: 'Отчёт' }))

      expect(confirmSpy).toHaveBeenCalledOnce()
      expect(field('Заголовок')).toHaveValue('Созвон!')
    })

    it('без изменений уход из формы не спрашивает', async () => {
      const user = await renderBoard()
      await user.click(screen.getByRole('button', { name: 'Созвон' }))
      await user.click(screen.getByRole('button', { name: 'Редактировать' }))

      await user.click(screen.getByRole('button', { name: 'Отмена' }))

      expect(confirmSpy).not.toHaveBeenCalled()
    })
  })

  it('открытие сайдбара не сбрасывает фильтр', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'работа' }))
    await waitFor(() => expect(cardTitles()).toEqual(['Созвон', 'Отчёт']))
    await user.click(screen.getByRole('button', { name: 'Отчёт' }))

    expect(screen.getByRole('button', { name: 'работа' })).toHaveAttribute('aria-pressed', 'true')
    expect(cardTitles()).toEqual(['Созвон', 'Отчёт'])
  })

  describe('ответы сервера', () => {
    it('422 показывается у поля, фокус на нём, форма остаётся открытой', async () => {
      api.respondOnce('POST', '/api/notes', () => validationError('title'))
      const user = await renderBoard()
      await user.click(screen.getByRole('button', { name: 'Новая записка' }))
      await user.type(field('Заголовок'), 'Черновик')

      await user.click(screen.getByRole('button', { name: 'Сохранить' }))

      expect(await screen.findByText('Сервер не принял это значение')).toBeInTheDocument()
      expect(field('Заголовок')).toHaveAttribute('aria-invalid', 'true')
      expect(field('Заголовок')).toHaveFocus()
      expect(screen.getByRole('complementary', { name: 'Новая записка' })).toBeInTheDocument()

      await user.type(field('Заголовок'), '!')
      expect(screen.queryByText('Сервер не принял это значение')).not.toBeInTheDocument()
    })

    it('другая ошибка сохранения — общее сообщение, черновик не теряется', async () => {
      api.respondOnce('PATCH', /^\/api\/notes\//, () => new Response(null, { status: 500 }))
      const user = await renderBoard()
      await user.click(screen.getByRole('button', { name: 'Созвон' }))
      await user.click(screen.getByRole('button', { name: 'Редактировать' }))
      await user.type(field('Заголовок'), '!')

      await user.click(screen.getByRole('button', { name: 'Сохранить' }))

      expect(await screen.findByText('Не удалось сохранить записку')).toBeInTheDocument()
      expect(field('Заголовок')).toHaveValue('Созвон!')
    })

    it('записка, которая после правки не подходит под фильтр, остаётся в просмотре', async () => {
      const user = await renderBoard()
      await user.click(screen.getByRole('button', { name: 'работа' }))
      await waitFor(() => expect(cardTitles()).toEqual(['Созвон', 'Отчёт']))
      await user.click(screen.getByRole('button', { name: 'Отчёт' }))
      await user.click(screen.getByRole('button', { name: 'Редактировать' }))

      await user.click(screen.getByRole('button', { name: 'Удалить тег «работа»' }))
      await user.click(screen.getByRole('button', { name: 'Сохранить' }))

      expect(await screen.findByRole('complementary', { name: 'Отчёт' })).toBeInTheDocument()
      await waitFor(() => expect(cardTitles()).toEqual(['Созвон']))
    })

    it('удалили последнюю записку с выбранным тегом — фильтр по нему снимается', async () => {
      const user = await renderBoard()
      await user.click(screen.getByRole('button', { name: 'покупки' }))
      await waitFor(() => expect(cardTitles()).toEqual(['Продукты']))
      await user.click(screen.getByRole('button', { name: 'Продукты' }))

      await user.click(screen.getByRole('button', { name: 'Удалить' }))

      await waitFor(() => expect(cardTitles()).toEqual(['Созвон', 'Отчёт']))
      expect(screen.queryByRole('button', { name: 'покупки' })).not.toBeInTheDocument()
      expect(screen.queryByText('Сбросьте фильтр, чтобы менять порядок')).not.toBeInTheDocument()
    })
  })
})

describe('BoardPage: перетаскивание и фильтр', () => {
  beforeEach(() => {
    installFakeApi(seed)
  })

  it('без фильтра у каждой карточки есть ручка перетаскивания', async () => {
    await renderBoard()

    expect(screen.getAllByRole('button', { name: /^Переместить/ })).toHaveLength(3)
    expect(screen.queryByText('Сбросьте фильтр, чтобы менять порядок')).not.toBeInTheDocument()
  })

  it('при активном фильтре ручек нет и видна подсказка', async () => {
    const user = await renderBoard()

    await user.click(screen.getByRole('button', { name: 'работа' }))

    expect(await screen.findByText('Сбросьте фильтр, чтобы менять порядок')).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /^Переместить/ })).toHaveLength(0)
  })
})

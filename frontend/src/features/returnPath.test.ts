import { describe, expect, it } from 'vitest'
import { returnPath } from './returnPath'

describe('returnPath', () => {
  it('возвращает путь приложения, с которого увели на вход', () => {
    expect(returnPath({ from: '/?tag=дом' })).toBe('/?tag=дом')
  })

  it.each([undefined, null, 'строка', {}, { from: 42 }, { from: 'https://evil.example' }, { from: '//evil.example' }, { from: '/login' }])(
    'для %j — доска',
    (state) => {
      expect(returnPath(state)).toBe('/')
    },
  )
})

import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  // Тесты подменяют fetch через vi.stubGlobal — после теста возвращаем настоящий.
  vi.unstubAllGlobals()
  // Сессия (токен и отметка «истекла») не переходит из теста в тест.
  localStorage.clear()
  sessionStorage.clear()
})

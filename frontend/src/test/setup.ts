import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  // Тесты подменяют fetch через vi.stubGlobal — после теста возвращаем настоящий.
  vi.unstubAllGlobals()
})

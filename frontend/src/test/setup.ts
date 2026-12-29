import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// jsdom has no screen size or pointer capture. Tests see a wide screen unless they say otherwise.
if (typeof window !== 'undefined') {
  window.matchMedia = () =>
    ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) as never
  HTMLElement.prototype.setPointerCapture = () => undefined
}

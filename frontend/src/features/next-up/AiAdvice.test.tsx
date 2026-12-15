import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import { AiAdvice } from './AiAdvice'

function show(recommendations: string[]) {
  return render(
    <MemoryRouter>
      <AiAdvice recommendations={recommendations} />
    </MemoryRouter>,
  )
}

it('renders Markdown and full advice for all recommendations without duplicated ordinal prefixes', () => {
  const ending = 'This last sentence must remain visible in the fifth recommendation.'
  show([
    '**1. Keep the session manageable.** Use familiar movements and leave room for more reps.',
    '2. **Protect your next training slot.** Prepare what you need.',
    '**3.** Track how you feel when waking.',
    '__4. Keep walking.__ Use an easy pace.',
    `**5. Record comparable weigh-ins.** ${'A longer explanation. '.repeat(30)}${ending}`,
  ])
  const list = screen.getByRole('list', { name: 'AI recommendations' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(5)
  expect(screen.getByText('Keep the session manageable.').tagName).toBe('STRONG')
  expect(screen.getByText('Keep walking.').tagName).toBe('STRONG')
  expect(list).toHaveTextContent(ending)
  expect(list).not.toHaveTextContent('**')
  expect(list).not.toHaveTextContent('1. Keep the session')
  expect(document.querySelector('.next-up-advice-copy')).not.toHaveClass('next-up-copy')
})

it('keeps meaningful decimal values and blocks embedded HTML, images, and clickable links', () => {
  show([
    '1.5 hours were recorded. <script>alert("unsafe")</script> ![remote](https://example.com/image.png) [Source](https://example.com)',
  ])
  const section = screen.getByRole('region', { name: 'AI advice' })
  expect(section).toHaveTextContent('1.5 hours were recorded.')
  expect(section.querySelector('script')).toBeNull()
  expect(section.querySelector('img')).toBeNull()
  expect(section.querySelector('a[href="https://example.com"]')).toBeNull()
})

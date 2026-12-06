import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LessonPage } from '../../src/lesson/LessonPage'
import { loadBalancing } from '../../src/lessons/load-balancing'

/** Press Tab until the element with this accessible name has focus. */
async function tabTo(name: RegExp | string) {
  for (let i = 0; i < 60; i++) {
    await userEvent.tab()
    const el = document.activeElement as HTMLElement | null
    const label = el?.getAttribute('aria-label') ?? el?.textContent ?? ''
    if (typeof name === 'string' ? label === name : name.test(label)) return el!
  }
  throw new Error(`could not reach ${name} with Tab`)
}

describe('keyboard only', () => {
  it('builds 4 small servers + a load balancer without a mouse', async () => {
    render(<LessonPage lesson={loadBalancing} />)
    await tabTo(/Build/)
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('tab', { name: /Build/ })).toHaveAttribute('aria-selected', 'true')
    await tabTo('Add small server')
    await userEvent.keyboard('{Enter}{Enter}{Enter}')
    await tabTo('Load balancer on')
    await userEvent.keyboard('{Enter}')
    expect(screen.getByText('$450 / $700 per month')).toBeInTheDocument()
    const selected = screen.getAllByRole('tab').filter(t => t.getAttribute('aria-selected') === 'true')
    expect(selected).toHaveLength(1)
  })
})

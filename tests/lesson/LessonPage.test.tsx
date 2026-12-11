import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LessonPage } from '../../src/lesson/LessonPage'
import { loadBalancing } from '../../src/lessons/load-balancing'

describe('LessonPage', () => {
  it('shows the title and six tabs', () => {
    render(<LessonPage lesson={loadBalancing} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Load Balancing' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab')).toHaveLength(6)
  })

  it('opens Learn from its tab', async () => {
    render(<LessonPage lesson={loadBalancing} />)
    await userEvent.click(screen.getByRole('tab', { name: /Learn/ }))
    expect(screen.getByRole('heading', { name: 'Scale out: three small servers' })).toBeInTheDocument()
  })

  it('steps through Learn to the recap, with a crash replay on the health-check step', async () => {
    render(<LessonPage lesson={loadBalancing} />)
    await userEvent.click(screen.getByRole('tab', { name: /Learn/ }))
    for (let i = 0; i < 3; i++) await userEvent.click(screen.getByRole('button', { name: 'Next →' }))
    expect(screen.getByRole('button', { name: '↻ Crash Server C again' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Next →' }))
    expect(screen.getByRole('heading', { name: 'Recap' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Your turn →' })).toBeInTheDocument()
  })

  it('shows the problem story and a traffic slider first', () => {
    render(<LessonPage lesson={loadBalancing} />)
    expect(screen.getByText(/goes viral/)).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: /Traffic/ })).toBeInTheDocument()
  })
})

import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LessonPage } from '../../src/lesson/LessonPage'
import { loadBalancing } from '../../src/lessons/load-balancing'

const built = { small: 4, medium: 0, big: 0, lb: true, rule: 'rr' }

async function openMath() {
  render(<LessonPage lesson={loadBalancing} saved={{ design: built }} />)
  await userEvent.click(screen.getByRole('tab', { name: /The math/ }))
}
async function answer(label: string, value: string) {
  const box = screen.getByRole('textbox', { name: new RegExp(label) })
  await userEvent.clear(box)
  await userEvent.type(box, value + '{Enter}')
}

describe('The math', () => {
  it('explains the hour-vs-day mistake', async () => {
    await openMath()
    await answer('Average traffic', '7222')
    expect(screen.getByText(/A day has 86,400/)).toBeInTheDocument()
  })
  it('marks a right answer', async () => {
    await openMath()
    await answer('Average traffic', '300')
    expect(screen.getByLabelText('Average traffic: correct')).toBeInTheDocument()
  })
  it('asks for a number instead of marking words wrong', async () => {
    await openMath()
    await answer('Average traffic', 'abc')
    expect(screen.getByText('Enter a number')).toBeInTheDocument()
    expect(screen.queryByLabelText('Average traffic: wrong')).not.toBeInTheDocument()
  })
  it('compares the finished worksheet with what you built', async () => {
    await openMath()
    const values: [string, string][] = [['Average traffic', '300'], ['Peak traffic', '3,000'], ['Room for bursts', '3300'], ['Small servers needed', '4'], ['Capacity left', '3000'], ['Monthly cost', '$450']]
    for (const [l, v] of values) await answer(l, v)
    expect(screen.getByText(/exactly what you built/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quick check →' })).toBeInTheDocument()
  })
})

describe('Quick check', () => {
  it('explains a wrong pick and scores the quiz', async () => {
    const onQuizScore = vi.fn()
    render(<LessonPage lesson={loadBalancing} onQuizScore={onQuizScore} />)
    await userEvent.click(screen.getByRole('tab', { name: /Quick check/ }))
    await userEvent.click(screen.getByRole('button', { name: '1 server' }))
    expect(screen.getByText(/uses the/)).toHaveTextContent('average')
    await userEvent.click(screen.getByRole('button', { name: 'Next question →' }))
    await userEvent.click(screen.getByRole('button', { name: /There’s no load balancer/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Next question →' }))
    await userEvent.click(screen.getByRole('button', { name: '4 small servers + load balancer' }))
    await userEvent.click(screen.getByRole('button', { name: 'Next question →' }))
    await userEvent.click(screen.getByRole('button', { name: 'The small server overloads' }))
    await userEvent.click(screen.getByRole('button', { name: 'See results' }))
    expect(screen.getByText('3 / 4 correct')).toBeInTheDocument()
    expect(onQuizScore).toHaveBeenCalledWith(3)
    expect(screen.getByRole('button', { name: 'Retry the ones I missed' })).toBeInTheDocument()
  })
})

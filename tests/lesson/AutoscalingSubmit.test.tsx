import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LessonPage } from '../../src/lesson/LessonPage'
import { autoscaling } from '../../src/lessons/autoscaling'

/** Build 2 always-on servers + an autoscaler with the given rule, then submit and skip the animation. */
async function submitWithRule(rule: string) {
  const onAccepted = vi.fn()
  render(<LessonPage lesson={autoscaling} onAccepted={onAccepted} />)
  await userEvent.click(screen.getByRole('tab', { name: /Build/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Autoscaler on' }))
  await userEvent.selectOptions(screen.getByRole('combobox'), rule)
  await userEvent.click(screen.getByRole('button', { name: /Submit: run 4 hidden cases/ }))
  await userEvent.click(screen.getByRole('button', { name: /Skip animation/ }))
  return onAccepted
}

describe('Autoscaling submit: usage bill and the cheapest design', () => {
  it('accepts the cheapest design and says so', async () => {
    const onAccepted = await submitWithRule('t65')
    expect(await screen.findByText('✅ Accepted')).toBeInTheDocument()
    expect(screen.getByText(/cheapest design that passes/)).toBeInTheDocument()
    expect(screen.getByText(/for the parts \+ \$\d+ usage bill/)).toBeInTheDocument()
    expect(onAccepted).toHaveBeenCalledTimes(1)
  })

  it('accepts a costlier passing design, and says what the best one costs without naming it', async () => {
    const onAccepted = await submitWithRule('t60')
    expect(await screen.findByText('✅ Accepted')).toBeInTheDocument()
    expect(screen.getByText(/Passing isn’t the same as best/)).toBeInTheDocument()
    expect(screen.getByText(/passes the same cases for/)).toBeInTheDocument()
    expect(screen.queryByText(/65%/)).not.toBeInTheDocument()
    expect(onAccepted).toHaveBeenCalledTimes(1)
  })

  it('rejects a design that passes every case but is over budget once the usage bill is added', async () => {
    const onAccepted = await submitWithRule('t30')
    expect(await screen.findByText('❌ Passed every case, but over budget')).toBeInTheDocument()
    expect(screen.queryByText('✅ Accepted')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Back to build/ })).toBeInTheDocument()
    expect(onAccepted).not.toHaveBeenCalled()
  })

  it('rejects the late rule on the case it breaks', async () => {
    const onAccepted = await submitWithRule('t85')
    expect(await screen.findByText(/Failed on case \d of 4/)).toBeInTheDocument()
    expect(onAccepted).not.toHaveBeenCalled()
  })
})

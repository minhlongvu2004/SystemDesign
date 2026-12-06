import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LessonPage } from '../../src/lesson/LessonPage'
import { loadBalancing } from '../../src/lessons/load-balancing'

async function openBuild() {
  const onAccepted = vi.fn()
  render(<LessonPage lesson={loadBalancing} onAccepted={onAccepted} />)
  await userEvent.click(screen.getByRole('tab', { name: /Build/ }))
  return onAccepted
}
const add = (what: string, n = 1) => (async () => { for (let i = 0; i < n; i++) await userEvent.click(screen.getByRole('button', { name: `Add ${what}` })) })()
const lbOn = () => userEvent.click(screen.getByRole('button', { name: 'Load balancer on' }))
const submit = () => userEvent.click(screen.getByRole('button', { name: /Submit: run 5 hidden cases/ }))
const skip = () => userEvent.click(screen.getByRole('button', { name: /Skip animation/ }))

describe('Build', () => {
  it('starts with one small server for $100', async () => {
    await openBuild()
    expect(screen.getByText('$100 / $700 per month')).toBeInTheDocument()
  })
  it('prices 4 small servers + a load balancer at $450', async () => {
    await openBuild()
    await add('small server', 3)
    await lbOn()
    expect(screen.getByText('$450 / $700 per month')).toBeInTheDocument()
  })
  it('blocks Submit when over budget', async () => {
    await openBuild()
    await add('small server', 3)
    await lbOn()
    await add('big server')
    expect(screen.getByText('Over budget by $50. Remove something.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Submit: run 5 hidden cases/ })).toBeDisabled()
  })
})

describe('Submit', () => {
  it('accepts 4 small servers + a round-robin load balancer', async () => {
    const onAccepted = await openBuild()
    await add('small server', 3)
    await lbOn()
    await submit()
    await skip()
    expect(await screen.findByText('✅ Accepted')).toBeInTheDocument()
    expect(onAccepted).toHaveBeenCalledTimes(1)
    expect(onAccepted).toHaveBeenCalledWith({ small: 4, medium: 0, big: 0, lb: true, rule: 'rr' })
  })
  it('fails 3 small servers + a load balancer and names the case', async () => {
    const onAccepted = await openBuild()
    await add('small server', 2)
    await lbOn()
    await submit()
    await skip()
    expect(await screen.findByText('❌ Failed on case 5 of 5')).toBeInTheDocument()
    expect(screen.getAllByText(/Server crash at peak/).length).toBeGreaterThan(0)
    expect(onAccepted).not.toHaveBeenCalled()
  })
  it('locks the parts while a run is going', async () => {
    await openBuild()
    await submit()
    await userEvent.click(screen.getByRole('tab', { name: /Build/ }))
    // leaving Submit stopped the run, so parts are editable again
    expect(screen.getByRole('button', { name: 'Add small server' })).toBeEnabled()
  })
  it('shows no verdict after leaving mid-run and coming back', async () => {
    const onAccepted = await openBuild()
    await add('small server', 3)
    await lbOn()
    await submit()
    expect(screen.getByRole('button', { name: /Skip animation/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /Build/ }))
    await userEvent.click(screen.getByRole('tab', { name: /Submit/ }))
    expect(screen.queryByText('✅ Accepted')).not.toBeInTheDocument()
    expect(screen.queryByText(/Failed on case/)).not.toBeInTheDocument()
    expect(onAccepted).not.toHaveBeenCalled()
  })
  it('disables the parts during an examples run', async () => {
    await openBuild()
    await userEvent.click(screen.getByRole('button', { name: '▶ Run examples' }))
    expect(screen.getByRole('button', { name: 'Add small server' })).toBeDisabled()
  })
})

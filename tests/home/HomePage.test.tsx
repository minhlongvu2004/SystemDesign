import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { HomePage } from '../../src/home/HomePage'
import { LESSONS, SECTIONS } from '../../src/lessons'
import { emptyProgress } from '../../src/progress/store'

describe('HomePage', () => {
  it('lists the section, the live lesson and the planned ones', () => {
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={emptyProgress()} />)
    expect(screen.getByRole('heading', { name: 'Scaling basics' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: new RegExp(LESSONS[0].title) })).toHaveTextContent('Start')
    expect(screen.queryAllByText('Coming soon')).toHaveLength(SECTIONS[0].planned.length)
  })
  it('locks a later lesson until the ones before it are accepted', () => {
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={emptyProgress()} />)
    expect(screen.queryByRole('link', { name: /Load Balancing/ })).toBeNull()
    expect(screen.getByText(/Load Balancing/).closest('.card')).toHaveTextContent('Locked')
  })
  it('marks a finished lesson complete', () => {
    const p = emptyProgress()
    p.lessons[LESSONS[0].id] = { parts: [true, true, true, true, true, true], accepted: true }
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={p} />)
    expect(screen.getByRole('link', { name: new RegExp(LESSONS[0].title) })).toHaveTextContent('✓ Complete')
  })
  it('shows a started lesson as continue', () => {
    const p = emptyProgress()
    p.lessons[LESSONS[0].id] = { parts: [true, false, false, false, false, false], accepted: false }
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={p} />)
    expect(screen.getByRole('link', { name: new RegExp(LESSONS[0].title) })).toHaveTextContent('Continue')
  })
  it('shows a route note', () => {
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={emptyProgress()} note="That lesson doesn’t exist yet." />)
    expect(screen.getByText('That lesson doesn’t exist yet.')).toBeInTheDocument()
  })
})

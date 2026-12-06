import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { HomePage } from '../../src/home/HomePage'
import { LESSONS, SECTIONS } from '../../src/lessons'
import { emptyProgress } from '../../src/progress/store'

describe('HomePage', () => {
  it('lists the section, the live lesson and the planned ones', () => {
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={emptyProgress()} />)
    expect(screen.getByRole('heading', { name: 'Scaling basics' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Load Balancing/ })).toHaveTextContent('Start')
    expect(screen.getAllByText('Coming soon')).toHaveLength(5)
  })
  it('marks a finished lesson complete', () => {
    const p = emptyProgress()
    p.lessons['load-balancing'] = { parts: [true, true, true, true, true, true], accepted: true }
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={p} />)
    expect(screen.getByRole('link', { name: /Load Balancing/ })).toHaveTextContent('✓ Complete')
  })
  it('shows a started lesson as continue', () => {
    const p = emptyProgress()
    p.lessons['load-balancing'] = { parts: [true, false, false, false, false, false], accepted: false }
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={p} />)
    expect(screen.getByRole('link', { name: /Load Balancing/ })).toHaveTextContent('Continue')
  })
  it('shows a route note', () => {
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={emptyProgress()} note="That lesson doesn’t exist yet." />)
    expect(screen.getByText('That lesson doesn’t exist yet.')).toBeInTheDocument()
  })
})

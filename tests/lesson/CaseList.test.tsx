import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CaseList } from '../../src/lesson/stages/CaseList'

describe('CaseList', () => {
  const cases = [{ name: 'Launch', desc: '3,000 req/s', need: 3000, dur: 5, from: 1, at: () => 3000 }]
  const results = [{ pass: false, failPct: 0, ms: 161, served: 10, dropped: 0, spareSec: 0 }]
  it('shows the average reply time when the lesson grades on it', () => {
    render(<CaseList cases={cases} results={results} running={null} hidden={false} showMs />)
    expect(screen.getByText(/161 ms/)).toBeInTheDocument()
  })
  it('leaves reply time out otherwise', () => {
    render(<CaseList cases={cases} results={results} running={null} hidden={false} />)
    expect(screen.queryByText(/161 ms/)).toBeNull()
  })
})

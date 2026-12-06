import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { estimation as L } from '../../src/lessons/estimation'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const hintFor = (servers: number) => {
  const r = grade(L, { servers })
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint({ servers }, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 13: estimation', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only 3 servers among affordable designs', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([{ servers: 3 }])
  })
  it('fails 1 server with a capacity hint', () => expect(hintFor(1)).toContain('handles about'))
  it('fails 2 servers on the launch peak, mentioning the average trap', () => expect(hintFor(2)).toContain('average'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, { servers: 3 }, seed).accepted).toBe(true)
      expect(grade(L, { servers: 2 }, seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual({ servers: 3 }))
})

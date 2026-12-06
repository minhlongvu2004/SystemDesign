import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { scalingUp as L } from '../../src/lessons/scaling-up'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (small: number, big: number, huge = 0) => ({ small, big, huge })
const hintFor = (x: Record<string, number>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 2: one server isn’t enough', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only one big server among affordable designs', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([d(0, 1)])
  })
  it('puts the huge server over budget', () => expect(affordableDesigns(L).some(x => x.huge === 1)).toBe(false))
  it('fails one small server with a capacity hint', () => expect(hintFor(d(1, 0))).toContain('handles about'))
  it('fails extra servers without a load balancer with an idle hint', () => {
    expect(hintFor(d(1, 1))).toContain('sat idle')
    expect(hintFor(d(3, 0))).toContain('sat idle')
  })
  it('keeps accepting one big server across seeds', () => {
    for (let seed = 1; seed <= 15; seed++) expect(grade(L, d(0, 1), seed).accepted).toBe(true)
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d(0, 1)))
})

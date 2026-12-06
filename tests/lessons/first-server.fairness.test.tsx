import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { firstServer as L } from '../../src/lessons/first-server'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const one = (size: string) => ({ tiny: 0, small: 0, medium: 0, large: 0, [size]: 1 })
const hintFor = (d: Record<string, number>) => {
  const r = grade(L, d)
  return renderToStaticMarkup(<>{L.submit.hint(d, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 1: your first server', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only the medium server among affordable designs', () => {
    const ok = affordableDesigns(L).filter(d => grade(L, d).accepted)
    expect(ok).toEqual([one('medium')])
  })
  it('puts the large server over budget', () => expect(affordableDesigns(L)).not.toContainEqual(one('large')))
  it('fails the small server with a capacity hint', () => {
    expect(grade(L, one('small')).accepted).toBe(false)
    expect(hintFor(one('small'))).toContain('handles about')
  })
  it('keeps accepting the medium server across seeds and failing the small one', () => {
    for (let seed = 1; seed <= 15; seed++) {
      expect(grade(L, one('medium'), seed).accepted).toBe(true)
      expect(grade(L, one('small'), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect({ ...one('medium'), ...L.math.plan }).toEqual(one('medium')))
})

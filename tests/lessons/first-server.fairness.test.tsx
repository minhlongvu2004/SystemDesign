import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { firstServer as L } from '../../src/lessons/first-server'
import { affordableDesigns, grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const one = (size: string) => ({ tiny: 0, small: 0, mid: 0, medium: 0, plus: 0, large: 0, [size]: 1 })
const hintFor = (d: Record<string, number>) => {
  const r = grade(L, d)
  return renderToStaticMarkup(<>{L.submit.hint(d, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 1: your first server', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets three sizes pass, and the medium one is the cheapest', () => {
    checkOneCheapest(L, { minPassing: 3, minGap: 40 })
    expect(passingDesigns(L).map(e => e.x)).toEqual([one('medium'), one('plus'), one('large')])
  })
  it('keeps the large server affordable, so just buying big passes', () => expect(affordableDesigns(L)).toContainEqual(one('large')))
  it('fails the small and the just-under-peak mid server with a capacity hint', () => {
    for (const s of ['small', 'mid']) {
      expect(grade(L, one(s)).accepted).toBe(false)
      expect(hintFor(one(s))).toContain('handles about')
    }
  })
  it('keeps the verdicts across seeds', () => {
    let midFailed = 0
    for (let seed = 1; seed <= 15; seed++) {
      expect(grade(L, one('medium'), seed).accepted).toBe(true)
      expect(grade(L, one('small'), seed).accepted).toBe(false)
      if (!grade(L, one('mid'), seed).accepted) midFailed++
    }
    expect(midFailed).toBeGreaterThanOrEqual(13)
  })
})

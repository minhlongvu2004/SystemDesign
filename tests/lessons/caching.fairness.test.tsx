import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { caching as L } from '../../src/lessons/caching'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (cache: '' | 'cacheS' | 'cacheM' | 'cacheL', bigDb = false) => ({ cacheS: 0, cacheM: 0, cacheL: 0, ...(cache ? { [cache]: 1 } : {}), bigDb })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 4: caching', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only the large cache among affordable designs', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([d('cacheL')])
  })
  it('fails no cache with a database hint', () => expect(hintFor(d(''))).toContain('database'))
  it('fails the medium cache because too many misses still reach the database', () => expect(hintFor(d('cacheM'))).toContain('still reach the database'))
  it('fails the bigger database alone and with a small cache', () => {
    expect(grade(L, d('', true)).accepted).toBe(false)
    expect(grade(L, d('cacheS', true)).accepted).toBe(false)
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 15; seed++) {
      expect(grade(L, d('cacheL'), seed).accepted).toBe(true)
      expect(grade(L, d('cacheM'), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d('cacheL')))
})

import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { caching as L } from '../../src/lessons/caching'
import { grade } from './fairness'
import { checkOneCheapest } from './cheapest'
import { checkLessonShape } from './lesson-shape'

type Cache = '' | 'cacheS' | 'cacheM' | 'cacheH' | 'cacheL' | 'cacheX'
const d = (cache: Cache, bigDb = false) => ({ cacheS: 0, cacheM: 0, cacheH: 0, cacheL: 0, cacheX: 0, ...(cache ? { [cache]: 1 } : {}), bigDb })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 4: caching', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets five designs pass, and the 95% cache alone is the cheapest', () => checkOneCheapest(L, { minPassing: 5, minGap: 50 }))
  it('fails no cache with a database hint', () => expect(hintFor(d(''))).toContain('database'))
  it('fails the medium caches because too many misses still reach the database', () => {
    expect(hintFor(d('cacheM'))).toContain('still reach the database')
    expect(hintFor(d('cacheH'))).toContain('still reach the database')
  })
  it('fails the bigger database alone and with a small cache', () => {
    expect(grade(L, d('', true)).accepted).toBe(false)
    expect(grade(L, d('cacheS', true)).accepted).toBe(false)
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 15; seed++) {
      expect(grade(L, d('cacheL'), seed).accepted).toBe(true)
      expect(grade(L, d('cacheM'), seed).accepted).toBe(false)
      expect(grade(L, d('cacheH'), seed).accepted).toBe(false)
    }
  })
})

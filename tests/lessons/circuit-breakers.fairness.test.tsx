import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { circuitBreakers as L } from '../../src/lessons/circuit-breakers'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

type B = 'none' | 'quick' | 'twitchy' | 'tight' | 'cautious' | 'lenient'
const d = (breaker: B, blocks: number) => ({ breaker, blocks })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return { failedAt: r.failedAt!, html: renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>) }
}

describe('lesson 15: circuit breakers', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))

  it('lets six designs pass, and the Tight breaker with 2,000 slots ($120) is the cheapest', () => {
    checkOneCheapest(L, { minPassing: 6, minGap: 60 })
    expect(passingDesigns(L).map(e => e.t)).toEqual([120, 180, 180, 240, 240, 240])
  })

  it('fails the hair-trigger breaker on the slow afternoon, however many slots you buy', () => {
    for (const blocks of [0, 2, 4]) {
      const h = hintFor(d('quick', blocks))
      expect(h.failedAt).toBe(1)
      expect(h.html).toContain('a little slower')
    }
  })

  it('fails the twitchy breaker only on the blip: it passes everything else, so it looks cheapest', () => {
    for (const blocks of [0, 1, 2, 4]) {
      const h = hintFor(d('twitchy', blocks))
      expect(h.failedAt).toBe(2)
      expect(h.html).toContain('360')
    }
  })

  it('fails with no breaker even on the biggest pool: the slots always run out', () => {
    const h = hintFor(d('none', 4))
    expect(h.failedAt).toBe(3)
    expect(h.html).toContain('3,750')
  })

  it('fails a breaker whose slots are too few for the moment it opens', () => {
    expect(hintFor(d('tight', 1)).failedAt).toBe(3)
    expect(hintFor(d('cautious', 2)).failedAt).toBe(3)
    expect(hintFor(d('lenient', 3)).failedAt).toBe(3)
    expect(hintFor(d('tight', 1)).html).toContain('worker slots')
  })

  it('keeps the verdicts across seeds', () => {
    let near = 0
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d('tight', 2), seed).accepted).toBe(true)
      expect(grade(L, d('cautious', 3), seed).accepted).toBe(true)
      expect(grade(L, d('lenient', 4), seed).accepted).toBe(true)
      expect(grade(L, d('tight', 1), seed).accepted).toBe(false)
      expect(grade(L, d('quick', 4), seed).accepted).toBe(false)
      expect(grade(L, d('twitchy', 4), seed).accepted).toBe(false)
      expect(grade(L, d('none', 4), seed).accepted).toBe(false)
      if (!grade(L, d('cautious', 2), seed).accepted) near++
    }
    expect(near).toBeGreaterThanOrEqual(10)
  })
})

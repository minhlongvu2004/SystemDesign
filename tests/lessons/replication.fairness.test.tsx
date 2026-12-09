import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { replication as L } from '../../src/lessons/replication'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

type M = 'async' | 'sync' | null
const d = (near: M, far: M) => ({ near: near != null, nearMode: near ?? 'async', far: far != null, farMode: far ?? 'async' })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('sync or async copies', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('passes a sync region copy ($200) and the zone + region mixes ($350)', () => {
    checkOneCheapest(L, { minPassing: 3, minGap: 150 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(200)
    expect(ok.some(e => e.x.near === true && e.x.nearMode === 'sync' && e.x.far === true && e.x.farMode === 'async')).toBe(true)
  })
  it('fails an async zone copy: confirmed orders are lost', () => expect(hintFor(d('async', null))).toContain('never reached it'))
  it('fails a sync zone copy alone when the region goes dark', () => expect(hintFor(d('sync', null))).toContain('Nothing outside the region'))
  it('fails two sync copies on reply time', () => expect(hintFor(d('sync', 'sync'))).toContain('ms'))
  it('loses about half a second of orders with an async zone copy, and about 1.5 s in a region outage', () => {
    expect(grade(L, d('async', null)).results[1].lost).toBeGreaterThan(700)
    const region = grade(L, d('sync', 'async')).results[2]
    expect(region.lost).toBeGreaterThan(2000)
    expect(region.lost).toBeLessThanOrEqual(5000)
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(null, 'sync'), seed).accepted).toBe(true)
      expect(grade(L, d('sync', 'async'), seed).accepted).toBe(true)
      expect(grade(L, d('sync', 'sync'), seed).accepted).toBe(false)
      expect(grade(L, d('async', 'async'), seed).accepted).toBe(false)
    }
  })
})

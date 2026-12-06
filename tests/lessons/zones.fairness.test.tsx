import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { zones as L } from '../../src/lessons/zones'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

type S = '' | 'zoneBSmall' | 'zoneBMid' | 'zoneC' | 'zoneB' | 'nearRegion' | 'farRegion'
const d = (standby: S) => ({ zoneBSmall: 0, zoneBMid: 0, zoneC: 0, zoneB: 0, nearRegion: 0, farRegion: 0, ...(standby ? { [standby]: 1 } : {}) })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 14: availability zones', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets three same-city standbys pass, and the 3,500 req/s one in Zone B ($210) is the cheapest', () => {
    checkOneCheapest(L, { minPassing: 3, minGap: 10 })
    expect(passingDesigns(L).map(e => e.t)).toEqual([210, 225, 250])
  })
  it('fails no standby on the outage', () => expect(hintFor(d(''))).toContain('nowhere else'))
  it('fails the small standby on capacity at the peak outage', () => expect(hintFor(d('zoneBSmall'))).toContain('handles about'))
  it('fails the next-region and overseas standbys on reply time', () => {
    expect(hintFor(d('nearRegion'))).toContain('ms')
    expect(hintFor(d('farRegion'))).toContain('ms')
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d('zoneBMid'), seed).accepted).toBe(true)
      expect(grade(L, d('zoneB'), seed).accepted).toBe(true)
      expect(grade(L, d('zoneBSmall'), seed).accepted).toBe(false)
      expect(grade(L, d('nearRegion'), seed).accepted).toBe(false)
      expect(grade(L, d('farRegion'), seed).accepted).toBe(false)
      expect(grade(L, d(''), seed).accepted).toBe(false)
    }
  })
})

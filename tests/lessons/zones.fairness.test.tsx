import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { zones as L } from '../../src/lessons/zones'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (standby: '' | 'zoneB' | 'farRegion') => ({ zoneB: standby === 'zoneB' ? 1 : 0, farRegion: standby === 'farRegion' ? 1 : 0 })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 14: availability zones', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only a standby in a second zone', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([d('zoneB')])
  })
  it('fails no standby on the outage', () => expect(hintFor(d(''))).toContain('nowhere else'))
  it('fails a far-region standby on reply time', () => expect(hintFor(d('farRegion'))).toContain('ms'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d('zoneB'), seed).accepted).toBe(true)
      expect(grade(L, d('farRegion'), seed).accepted).toBe(false)
      expect(grade(L, d(''), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d('zoneB')))
})

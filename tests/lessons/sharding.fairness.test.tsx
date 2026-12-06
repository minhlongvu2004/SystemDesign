import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { sharding as L } from '../../src/lessons/sharding'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (extra: number, key: 'id' | 'country' | 'date') => ({ extra, key })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 10: sharding', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only 3 shards split by customer ID among affordable designs', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([d(2, 'id')])
  })
  it('fails one database with a single-database hint', () => expect(hintFor(d(0, 'id'))).toContain('one database'))
  it('fails 2 even shards with a busiest-shard hint', () => expect(hintFor(d(1, 'id'))).toContain('busiest shard'))
  it('fails a country key with a country hint', () => expect(hintFor(d(2, 'country'))).toContain('one country'))
  it('fails a date key with a today hint', () => expect(hintFor(d(2, 'date'))).toContain('today'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(2, 'id'), seed).accepted).toBe(true)
      expect(grade(L, d(1, 'id'), seed).accepted).toBe(false)
      expect(grade(L, d(2, 'country'), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d(2, 'id')))
})

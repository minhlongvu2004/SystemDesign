import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { sharding as L } from '../../src/lessons/sharding'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (extra: number, key: 'id' | 'country' | 'date' | 'surname', bigShards = false) => ({ extra, key, bigShards })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 10: sharding', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets many designs pass, and 3 shards split by customer ID ($240) are the cheapest', () => {
    checkOneCheapest(L, { minPassing: 8, minGap: 20 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(240)
    // upgrading the databases works too, but costs more than adding a shard
    expect(ok.some(e => e.x.bigShards === true && e.t === 270)).toBe(true)
  })
  it('fails one database with a single-database hint', () => expect(hintFor(d(0, 'id'))).toContain('one database'))
  it('fails 2 even shards with a busiest-shard hint', () => expect(hintFor(d(1, 'id'))).toContain('busiest shard'))
  it('fails a country key with a country hint', () => expect(hintFor(d(2, 'country'))).toContain('one country'))
  it('fails a date key with a today hint', () => expect(hintFor(d(2, 'date'))).toContain('today'))
  it('fails a surname key on 3 shards with a letters hint, but passes it on 4', () => {
    expect(hintFor(d(2, 'surname'))).toContain('Surnames')
    expect(grade(L, d(3, 'surname')).accepted).toBe(true)
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(2, 'id'), seed).accepted).toBe(true)
      expect(grade(L, d(1, 'id'), seed).accepted).toBe(false)
      expect(grade(L, d(2, 'country'), seed).accepted).toBe(false)
      expect(grade(L, d(2, 'surname'), seed).accepted).toBe(false)
      // a country key stays a hot shard on 4 shards too (46% of 2,400 = 1,104 on a 1,000 shard)
      expect(grade(L, d(3, 'country'), seed).accepted).toBe(false)
    }
  })
})

import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readReplicas as L } from '../../src/lessons/read-replicas'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (replicas: number, largeReplicas = 0, bigPrimary = false) => ({ replicas, largeReplicas, bigPrimary })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 9: read replicas', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets five designs pass, and 1 large + 1 normal replica ($430) is the cheapest, ahead of 3 normal ones ($450)', () => {
    checkOneCheapest(L, { minPassing: 5, minGap: 10 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(430)
    expect(ok.map(e => e.t)).toContain(450)
  })
  it('fails no replicas with a primary hint', () => expect(hintFor(d(0))).toContain('primary'))
  it('fails a bigger primary alone', () => expect(grade(L, d(0, 0, true)).accepted).toBe(false))
  it('fails capacity just short of the reads, with a reads hint', () => {
    expect(hintFor(d(2))).toContain('reads per second')
    expect(hintFor(d(0, 1))).toContain('reads per second')
    expect(hintFor(d(1, 0))).toContain('reads per second')
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(1, 1), seed).accepted).toBe(true)
      expect(grade(L, d(3), seed).accepted).toBe(true)
      expect(grade(L, d(2), seed).accepted).toBe(false)
      expect(grade(L, d(0, 0, true), seed).accepted).toBe(false)
    }
  })
})

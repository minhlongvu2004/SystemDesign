import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { cdn as L } from '../../src/lessons/cdn'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

type C = '' | 'cdnBasic' | 'cdnPlus' | 'cdnMost' | 'cdnFull' | 'cdnMax'
const d = (c: C, bigOrigin = false) => ({ cdnBasic: 0, cdnPlus: 0, cdnMost: 0, cdnFull: 0, cdnMax: 0, ...(c ? { [c]: 1 } : {}), bigOrigin })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 8: CDN', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('grades on reply time', () => expect(L.submit.maxMs).toBe(150))
  it('lets six designs pass, and the 75% CDN ($65) is the cheapest', () => {
    checkOneCheapest(L, { minPassing: 6, minGap: 30 })
    expect(passingDesigns(L)[0].t).toBe(65)
  })
  it('fails the CDNs below the 69% line on reply time, even with a bigger origin', () => {
    for (const c of ['cdnBasic', 'cdnPlus'] as const) {
      expect(hintFor(d(c))).toContain('averaged about')
      expect(hintFor(d(c, true))).toContain('averaged about')
    }
  })
  it('fails a bigger origin with no CDN', () => expect(grade(L, d('', true)).accepted).toBe(false))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d('cdnMost'), seed).accepted).toBe(true)
      expect(grade(L, d('cdnFull'), seed).accepted).toBe(true)
      expect(grade(L, d('cdnPlus'), seed).accepted).toBe(false)
      expect(grade(L, d('cdnBasic', true), seed).accepted).toBe(false)
    }
  })
})

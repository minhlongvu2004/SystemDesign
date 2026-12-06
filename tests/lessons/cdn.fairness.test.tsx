import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { cdn as L } from '../../src/lessons/cdn'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (c: '' | 'cdnBasic' | 'cdnFull', bigOrigin = false) => ({ cdnBasic: c === 'cdnBasic' ? 1 : 0, cdnFull: c === 'cdnFull' ? 1 : 0, bigOrigin })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 8: CDN', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('grades on reply time', () => expect(L.submit.maxMs).toBe(150))
  it('accepts only the full CDN among affordable designs', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([d('cdnFull')])
  })
  it('fails the images-only CDN on reply time', () => expect(hintFor(d('cdnBasic'))).toContain('averaged about'))
  it('fails the images-only CDN even with a bigger origin', () => expect(hintFor(d('cdnBasic', true))).toContain('averaged about'))
  it('fails a bigger origin with no CDN', () => expect(grade(L, d('', true)).accepted).toBe(false))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d('cdnFull'), seed).accepted).toBe(true)
      expect(grade(L, d('cdnBasic', true), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d('cdnFull')))
})

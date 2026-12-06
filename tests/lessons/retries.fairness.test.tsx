import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { retries as L } from '../../src/lessons/retries'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (policy: 'none' | 'instant' | 'backoff' | 'budget') => ({ policy })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 12: retries', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only backoff with a retry budget', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([d('budget')])
  })
  it('fails no retries on the hiccup', () => {
    expect(grade(L, d('none')).failedAt).toBe(1)
    expect(hintFor(d('none'))).toContain('nobody tried again')
  })
  it('fails instant retries on the spike', () => {
    expect(grade(L, d('instant')).failedAt).toBe(2)
    expect(hintFor(d('instant'))).toContain('straight back')
  })
  it('fails backoff alone on the spike', () => {
    expect(grade(L, d('backoff')).failedAt).toBe(2)
    expect(hintFor(d('backoff'))).toContain('never caught up')
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d('budget'), seed).accepted).toBe(true)
      expect(grade(L, d('none'), seed).accepted).toBe(false)
      expect(grade(L, d('backoff'), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d('budget')))
})

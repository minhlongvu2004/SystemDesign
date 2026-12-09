import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { idempotency as L } from '../../src/lessons/idempotency'
import { grade } from './fairness'
import { passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (policy: 'none' | 'once' | 'backoff', keys: boolean, wait: 'short' | 'long' = 'short') => ({ policy, wait, keys })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('safe retries', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('passes any retry rule with keys ($40), and nothing without both', () => {
    const ok = passingDesigns(L)
    expect(ok.length).toBe(4)
    expect(ok.every(e => e.t === 40 && e.x.keys === true && e.x.policy !== 'none')).toBe(true)
    expect(ok.some(e => e.x.policy === 'once') && ok.some(e => e.x.policy === 'backoff')).toBe(true)
    expect(grade(L, L.submit.best!).accepted).toBe(true)
  })
  it('fails no retries on the blink', () => expect(hintFor(d('none', true))).toContain('blink'))
  it('fails blind retries on the hang, even with a 5 s wait', () => {
    expect(hintFor(d('once', false))).toContain('charged twice')
    expect(hintFor(d('backoff', false, 'long'))).toContain('5 s')
    expect(grade(L, d('once', false)).results[2].dup).toBeGreaterThan(1000)
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d('once', true), seed).accepted).toBe(true)
      expect(grade(L, d('none', true), seed).accepted).toBe(false)
      expect(grade(L, d('backoff', false), seed).accepted).toBe(false)
    }
  })
})

import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { sessions as L } from '../../src/lessons/sessions'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (servers: number, stores: number, medium = 0) => ({ servers, medium, stores })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('stateless servers', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets several server mixes pass, and 4 small servers + a store and standby ($520) are the cheapest', () => {
    checkOneCheapest(L, { minPassing: 4, minGap: 50 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(520)
    // every passing design moved the sessions out and gave the store a standby
    expect(ok.every(e => e.x.stores === 2)).toBe(true)
    // medium servers pass too
    expect(ok.some(e => Number(e.x.medium) > 0)).toBe(true)
  })
  it('fails too few servers with a capacity hint', () => expect(hintFor(d(2, 2))).toContain('together'))
  it('fails sticky sessions with a lost-carts hint, however many servers', () => {
    expect(hintFor(d(4, 0))).toContain('lost their')
    expect(hintFor(d(6, 0))).toContain('lost their')
  })
  it('fails 3 stateless servers when one crashes', () => expect(hintFor(d(3, 2))).toContain('servers left'))
  it('fails a store without a standby', () => expect(hintFor(d(4, 1))).toContain('no standby'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(4, 2), seed).accepted).toBe(true)
      expect(grade(L, d(1, 2, 2), seed).accepted).toBe(true)
      expect(grade(L, d(3, 2), seed).accepted).toBe(false)
      expect(grade(L, d(6, 0), seed).accepted).toBe(false)
      expect(grade(L, d(4, 1), seed).accepted).toBe(false)
    }
  })
})

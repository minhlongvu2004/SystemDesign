import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { consistentHashing as L } from '../../src/lessons/consistent-hashing'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (scheme: 'mod' | 'ring' | 'vnodes', bigDb = false) => ({ scheme, bigDb })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('consistent hashing', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('passes virtual nodes for $0, and any rule with a bigger database for $400', () => {
    checkOneCheapest(L, { minPassing: 4, minGap: 400 })
    expect(passingDesigns(L)[0].t).toBe(0)
    expect(passingDesigns(L).filter(e => e.x.bigDb === true)).toHaveLength(3)
  })
  it('fails remainder splitting when a node joins', () => expect(hintFor(d('mod'))).toContain('mod 5'))
  it('fails a plain ring when the big node crashes', () => expect(hintFor(d('ring'))).toContain('60%'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d('vnodes'), seed).accepted).toBe(true)
      expect(grade(L, d('ring'), seed).accepted).toBe(false)
      expect(grade(L, d('mod'), seed).accepted).toBe(false)
    }
  })
})

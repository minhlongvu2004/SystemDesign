import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { messageQueues as L } from '../../src/lessons/message-queues'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

type Q = '' | 'queueS' | 'queueT' | 'queueM' | 'queueL' | 'queueX'
const d = (workers: number, q: Q) => ({ workers, queueS: 0, queueT: 0, queueM: 0, queueL: 0, queueX: 0, ...(q ? { [q]: 1 } : {}) })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 7: message queues', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets many designs pass, and 2 workers + the 6,000-order queue are the cheapest ($250)', () => {
    checkOneCheapest(L, { minPassing: 6, minGap: 5 })
    expect(passingDesigns(L)[0].t).toBe(250)
  })
  it('fails no queue with a nowhere-to-wait hint', () => expect(hintFor(d(2, ''))).toContain('nowhere to wait'))
  it('fails the small queues because the rush overflows them', () => {
    expect(hintFor(d(2, 'queueS'))).toContain('holds only')
    expect(hintFor(d(2, 'queueT'))).toContain('holds only')
  })
  it('fails one worker with a big queue because orders wait too long', () => expect(hintFor(d(1, 'queueL'))).toContain('waited too long'))
  it('keeps the verdicts across seeds', () => {
    let tooSmall = 0
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(2, 'queueM'), seed).accepted).toBe(true)
      expect(grade(L, d(2, 'queueL'), seed).accepted).toBe(true)
      expect(grade(L, d(2, 'queueS'), seed).accepted).toBe(false)
      expect(grade(L, d(1, 'queueL'), seed).accepted).toBe(false)
      if (!grade(L, d(2, 'queueT'), seed).accepted) tooSmall++
    }
    // the 3,500-order queue is just short of the 4,000 backlog: it fails nearly always, and always at the real seed
    expect(tooSmall).toBeGreaterThanOrEqual(10)
    expect(grade(L, d(2, 'queueT')).accepted).toBe(false)
  })
})

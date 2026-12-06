import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { messageQueues as L } from '../../src/lessons/message-queues'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (workers: number, q: '' | 'queueS' | 'queueL') => ({ workers, queueS: q === 'queueS' ? 1 : 0, queueL: q === 'queueL' ? 1 : 0 })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 7: message queues', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only 2 workers with the large queue', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([d(2, 'queueL')])
  })
  it('fails no queue with a nowhere-to-wait hint', () => expect(hintFor(d(2, ''))).toContain('nowhere to wait'))
  it('fails the small queue because the rush overflows it', () => expect(hintFor(d(2, 'queueS'))).toContain('holds only'))
  it('fails one worker with a big queue because orders wait too long', () => expect(hintFor(d(1, 'queueL'))).toContain('waited too long'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(2, 'queueL'), seed).accepted).toBe(true)
      expect(grade(L, d(2, 'queueS'), seed).accepted).toBe(false)
      expect(grade(L, d(1, 'queueL'), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d(2, 'queueL')))
})

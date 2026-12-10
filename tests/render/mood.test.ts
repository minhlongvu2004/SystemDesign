import { describe, it, expect } from 'vitest'
import { moodTarget, createMoodTracker } from '../../src/render/mood'

const stats = (dropPct: number, ms: number | null = 60) => ({ served: 1000, dropped: 0, dropPct, ms })

describe('moodTarget', () => {
  it('is angry above 5% failing', () => expect(moodTarget(stats(0.06))).toBe(2))
  it('is waiting when a few requests fail', () => expect(moodTarget(stats(0.01))).toBe(1))
  it('is waiting when replies are slow', () => expect(moodTarget(stats(0, 250))).toBe(1))
  it('is happy when fast and nothing fails', () => expect(moodTarget(stats(0, 60))).toBe(0))
  it('is happy when nothing has been served yet', () => expect(moodTarget(stats(0, null))).toBe(0))
  it('is angry right after something was done twice', () => expect(moodTarget({ ...stats(0), dupRecent: true })).toBe(2))
  it('minds a slow p95 only when the lesson grades it', () => {
    expect(moodTarget({ ...stats(0, 150), p95: 500 })).toBe(0)
    expect(moodTarget({ ...stats(0, 150), p95: 500 }, true)).toBe(1)
  })
})

describe('createMoodTracker', () => {
  const hold = (t: ReturnType<typeof createMoodTracker>, target: 0 | 1 | 2, seconds: number) => {
    let m = 0
    for (let i = 0; i < Math.round(seconds / 0.05); i++) m = t.update(target, 0.05)
    return m
  }
  it('gets worse only after 0.4 s and better only after 1.2 s', () => {
    const t = createMoodTracker()
    expect(hold(t, 2, 0.3)).toBe(0)
    expect(hold(t, 2, 0.15)).toBe(2)
    expect(hold(t, 0, 1.0)).toBe(2)
    expect(hold(t, 0, 0.25)).toBe(0)
  })
  it('resets the hold when the target matches again', () => {
    const t = createMoodTracker()
    hold(t, 2, 0.3)
    hold(t, 0, 0.05)
    expect(hold(t, 2, 0.3)).toBe(0)
  })
})

describe('mood across worlds', () => {
  it('starts calm when a new world is shown, instead of carrying over the last one\'s anger', () => {
    const t = createMoodTracker()
    const a = {}, b = {}
    expect(t.update(2, 0.5, a)).toBe(2)
    expect(t.update(0, 0.016, b)).toBe(0)
  })
  it('keeps following the same world as before', () => {
    const t = createMoodTracker()
    const a = {}
    t.update(2, 0.5, a)
    expect(t.update(0, 0.016, a)).toBe(2)
  })
})

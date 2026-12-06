import { describe, it, expect } from 'vitest'
import { frameSteps } from '../../src/lesson/useSimulation'
import { STEP } from '../../src/sim/constants'

describe('frameSteps', () => {
  it('caps a huge frame gap (background tab) at 15 steps with no backlog', () => {
    const r = frameSteps(0, 10)
    expect(r.steps).toBe(15)
    expect(r.accumulator).toBeLessThan(STEP * 15)
  })
  it('runs one step for one 60 Hz frame', () => {
    expect(frameSteps(0, 1 / 60).steps).toBe(1)
  })
  it('carries leftover time to the next frame', () => {
    const a = frameSteps(0, STEP * 0.6)
    expect(a.steps).toBe(0)
    expect(frameSteps(a.accumulator, STEP * 0.6).steps).toBe(1)
  })
})

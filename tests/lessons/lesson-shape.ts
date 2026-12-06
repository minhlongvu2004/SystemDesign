import { expect } from 'vitest'
import { sanitizeDesign, designCost } from '../../src/lessons/designs'
import { createShownWorld, setTraffic, stepWorld, liveStats } from '../../src/sim/world'
import type { Lesson } from '../../src/lessons/types'

/** Checks every lesson file must pass, whatever its topic. */
export function checkLessonShape(L: Lesson): void {
  expect(L.times).toHaveLength(6)
  expect(L.learn.length).toBeGreaterThanOrEqual(3)
  expect(L.quiz.length).toBeGreaterThanOrEqual(3)
  for (const q of L.quiz) expect(q.options.filter(o => o.correct)).toHaveLength(1)
  expect(sanitizeDesign(L, L.build.start)).toEqual(L.build.start)
  expect(designCost(L.build.parts, L.math.plan)).toBeLessThanOrEqual(L.build.budget)
  for (const r of L.math.rows) expect(r.accept(r.answer)).toBe(true)
  // the problem's slider can reach a breaking point
  const w = createShownWorld(L.problem.topology, 1, L.problem.events)
  setTraffic(w, L.problem.slider.max)
  let worst = 0
  for (let i = 0; i < 60 * 6; i++) { stepWorld(w); if (i > 120) worst = Math.max(worst, liveStats(w).dropPct) }
  expect(worst).toBeGreaterThan(L.problem.breakAt.failPct)
}

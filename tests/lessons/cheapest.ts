import { expect } from 'vitest'
import { designCost } from '../../src/lessons/designs'
import type { Design, Lesson } from '../../src/lessons/types'
import { affordableDesigns, grade } from './fairness'

/** A design's monthly total (parts + any usage bill) if it passes every hidden case, otherwise null. */
export function totalIfPasses(L: Lesson, x: Design, seed = L.submit.seed): number | null {
  const r = grade(L, x, seed)
  if (!r.accepted) return null
  return designCost(L.build.parts, x) + (L.submit.bill ? L.submit.bill.extra(x, r.results) : 0)
}

/** Every design that passes the hidden cases within the budget, cheapest first. */
export function passingDesigns(L: Lesson): { x: Design; t: number }[] {
  return affordableDesigns(L)
    .map(x => ({ x, t: totalIfPasses(L, x) }))
    .filter((e): e is { x: Design; t: number } => e.t != null && e.t <= L.build.budget)
    .sort((a, b) => a.t - b.t)
}

/** The shared promise of every lesson: several ways pass, exactly one is cheapest, and the math step leads to it. */
export function checkOneCheapest(L: Lesson, opts: { minPassing?: number; minGap?: number } = {}): void {
  const ok = passingDesigns(L)
  expect(ok.length).toBeGreaterThanOrEqual(opts.minPassing ?? 3)
  // the lesson's best design must cost as little as anything that passes (designs can tie when options are priced alike)
  const sameDesign = (a: Design, b: Design) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => a[k] === b[k])
  const best = ok.find(e => sameDesign(e.x, L.submit.best!))
  expect(best, 'the best design must pass').toBeDefined()
  expect(best!.t).toBe(ok[0].t)
  // the plan may leave out choices that don't change the cost (such as a balancing rule), but never disagree with the best design
  for (const [k, v] of Object.entries(L.math.plan)) expect(L.submit.best![k], `plan.${k}`).toBe(v)
  expect(ok.find(e => e.t > ok[0].t)!.t - ok[0].t).toBeGreaterThanOrEqual(opts.minGap ?? 1)
}

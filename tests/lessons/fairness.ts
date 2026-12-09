import { gradeAll } from '../../src/sim/runner'
import { designCost } from '../../src/lessons/designs'
import type { Design, Lesson } from '../../src/lessons/types'

/** Grade a design on a lesson's hidden cases, as Submit does. */
export const grade = (L: Lesson, d: Design, seed = L.submit.seed) =>
  gradeAll({ mode: 'submit', cases: L.submit.cases, topology: L.build.topology(d), seed, maxFailPct: L.submit.maxFailPct, maxMs: L.submit.maxMs, maxLost: L.submit.maxLost, maxP95: L.submit.maxP95, maxDup: L.submit.maxDup, maxWriteFailPct: L.submit.maxWriteFailPct })

/** Every design the Build shop allows that fits the budget and has something in it. */
export function affordableDesigns(L: Lesson): Design[] {
  let out: Design[] = [{}]
  for (const p of L.build.parts) {
    const values: (number | boolean | string)[] =
      p.type === 'count' ? Array.from({ length: p.max + 1 }, (_, i) => i) : p.type === 'toggle' ? [false, true] : p.options.map(o => o.value)
    out = out.flatMap(d => values.map(v => ({ ...d, [p.id]: v })))
  }
  const g = L.build.group
  return out.filter(
    d =>
      designCost(L.build.parts, d) <= L.build.budget &&
      !L.build.isEmpty(d) &&
      (!g || g.parts.reduce((a, id) => a + Number(d[id]), 0) <= g.max),
  )
}

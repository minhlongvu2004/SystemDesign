import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { gradeAll } from '../../src/sim/runner'
import { designCost } from '../../src/lessons/designs'
import { loadBalancing as L } from '../../src/lessons/load-balancing'
import type { Design } from '../../src/lessons/types'

const grade = (d: Design, seed = L.submit.seed) =>
  gradeAll({ mode: 'submit', cases: L.submit.cases, topology: L.build.topology(d), seed, maxFailPct: L.submit.maxFailPct })

function affordableDesigns(): Design[] {
  const out: Design[] = []
  for (let small = 0; small <= 6; small++)
    for (let big = 0; big <= 6; big++) {
      if (small + big < 1 || small + big > 6) continue
      out.push({ small, big, lb: false, rule: 'rr' })
      for (const rule of ['rr', 'random', 'least']) out.push({ small, big, lb: true, rule })
    }
  return out.filter(d => designCost(L.build.parts, d) <= L.build.budget)
}

describe('load balancing lesson is fair (spec §5.4)', () => {
  it('accepts only 4 small servers + a load balancer', () => {
    const accepted = affordableDesigns().filter(d => grade(d).accepted)
    expect(accepted.length).toBeGreaterThan(0)
    for (const d of accepted) expect([d.small, d.big, d.lb]).toEqual([4, 0, true])
  })
  it('accepts 4 small + load balancer with round robin and with least busy', () => {
    expect(grade({ small: 4, big: 0, lb: true, rule: 'rr' }).accepted).toBe(true)
    expect(grade({ small: 4, big: 0, lb: true, rule: 'least' }).accepted).toBe(true)
  })
  it('fails 3 small + load balancer when a server crashes at peak, with a hint about the lost server', () => {
    const d = { small: 3, big: 0, lb: true, rule: 'rr' }
    const r = grade(d)
    expect(r.failedAt).toBe(4)
    const hint = renderToStaticMarkup(<>{L.submit.hint(d, 4, r.results[4])}</>)
    expect(hint).toContain('Without your biggest server')
  })
  it('fails 1 small + 1 big with round robin and hints at unequal shares', () => {
    const d = { small: 1, big: 1, lb: true, rule: 'rr' }
    const r = grade(d)
    expect(r.accepted).toBe(false)
    const hint = renderToStaticMarkup(<>{L.submit.hint(d, r.failedAt!, r.results[r.failedAt!])}</>)
    expect(hint).toContain('same share')
  })
  it('keeps accepting the intended designs with other seeds (clear margin)', () => {
    for (const seed of [3, 11, 29]) {
      expect(grade({ small: 4, big: 0, lb: true, rule: 'rr' }, seed).accepted).toBe(true)
      expect(grade({ small: 4, big: 0, lb: true, rule: 'least' }, seed).accepted).toBe(true)
    }
  })
})

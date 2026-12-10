/** Small helpers shared by lesson files. */
import type { NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { SERVER_COLORS } from '../render/palette'

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

/** Real traffic wobbles ±10% around its level. */
export const burst = (t: number) => 1 + 0.1 * Math.sin(t * 2.3)

/** Steady practice runs at a few traffic levels, long enough (7 s) for an overloaded part's queue to fill and start failing. */
export const steadyExamples = (levels: number[]): TrafficCase[] =>
  levels.map((v, i) => ({ name: `Example ${i + 1}`, desc: `${fmt(v)} req/s`, need: v, at: () => v, dur: 7, from: 1 }))

export interface ServerPick {
  label: string
  capacity: number
  /** drawn as this many racks (a bigger machine) */
  racks?: number
}

/**
 * Shoppers send everything to the first server; any others get no traffic (no load balancer yet).
 * Servers are named in the order given.
 */
export function directTopology(servers: ServerPick[], colX = [170, 520]): Topology {
  const specs: NodeSpec[] = servers.map((s, i) => ({ id: `s${i}`, kind: 'server', col: 1, label: s.label, capacity: s.capacity, color: SERVER_COLORS[i], ...(s.racks ? { racks: s.racks } : {}) }))
  return {
    colX,
    nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: specs.length ? [specs[0].id] : [] }, ...specs],
  }
}

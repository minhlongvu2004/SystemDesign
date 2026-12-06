import { H } from './constants'
import type { BlockKind, NodeId, Topology, Vec } from './types'

/** Half-width of each kind's card: dots leave and arrive at card edges. */
export const EDGE: Record<BlockKind, number> = { shoppers: 45, balancer: 52, server: 62, cache: 50, database: 62, bots: 45, limiter: 50, queue: 56 }

export function layout(t: Topology): Record<NodeId, Vec> {
  const byCol = new Map<number, NodeId[]>()
  for (const n of t.nodes) byCol.set(n.col, [...(byCol.get(n.col) ?? []), n.id])
  const pos: Record<NodeId, Vec> = {}
  for (const n of t.nodes) {
    const col = byCol.get(n.col)!
    const i = col.indexOf(n.id), count = col.length
    const gap = count === 1 ? 0 : Math.min(92, 340 / (count - 1))
    pos[n.id] = { x: t.colX[n.col], y: n.y ?? H / 2 + (i - (count - 1) / 2) * gap }
  }
  return pos
}

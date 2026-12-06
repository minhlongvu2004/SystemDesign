import { DOT_MAX_S, DOT_MIN_S, DOT_SPEED } from './constants'
import { EDGE } from './layout'
import type { NodeId, ServerState, Vec, World } from './types'

export const IN_COLOR = '#64748b'
export const REPLY_COLOR = 'rgba(16,185,129,.4)'

function travel(from: Vec, to: Vec): number {
  return Math.min(DOT_MAX_S, Math.max(DOT_MIN_S, Math.hypot(to.x - from.x, to.y - from.y) / DOT_SPEED))
}

/** Send a request dot from one node's right edge to another node's left edge. */
export function sendRequest(w: World, fromId: NodeId, toId: NodeId, color: string, jitterY = 0): void {
  const a = w.pos[fromId], b = w.pos[toId]
  const from = { x: a.x + EDGE[w.specs[fromId].kind], y: a.y + jitterY }
  const to = { x: b.x - EDGE[w.specs[toId].kind], y: b.y }
  w.dots.push({ from, to, t: 0, dur: travel(from, to), color, kind: 'request', target: toId, source: fromId })
}

/** Record a served request and send a (visual-only) reply back to the shoppers. */
export function recordServe(w: World, serverId: NodeId, wait: number): void {
  w.events.push({ t: w.now, type: 'serve', wait })
  w.counters.served++
  const s = w.nodes[serverId] as ServerState
  if (s.kind === 'server') s.lastServe = w.now
  const shop = w.topology.nodes.find(n => n.kind === 'shoppers')
  if (!shop) return
  const a = w.pos[serverId], b = w.pos[shop.id]
  const from = { x: a.x - EDGE.server, y: a.y + 8 }
  const to = { x: b.x + EDGE.shoppers, y: b.y + 14 }
  w.dots.push({ from, to, t: 0, dur: travel(from, to), color: REPLY_COLOR, kind: 'reply', target: null, source: null })
}

/** Record a dropped request where it was lost; it falls off the screen in red. */
export function recordDrop(w: World, at: Vec, serverId?: NodeId): void {
  w.events.push({ t: w.now, type: 'drop' })
  w.counters.dropped++
  if (serverId) {
    const s = w.nodes[serverId]
    if (s.kind === 'server') s.lastDrop = w.now
  }
  w.falling.push({ x: at.x, y: at.y, vx: -20 - w.rng.next() * 30, vy: -40, life: 1 })
}

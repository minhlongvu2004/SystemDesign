import { DOT_MAX_S, DOT_MIN_S, DOT_SPEED } from './constants'
import { EDGE } from './layout'
import { REQ_PER_DOT } from './constants'
import type { Client, Dot, Hold, NodeId, NodeSpec, ServerState, Vec, World } from './types'

export const IN_COLOR = '#64748b'
export const BOT_COLOR = '#334155'
export const REPLY_COLOR = 'rgba(16,185,129,.4)'

function travel(from: Vec, to: Vec): number {
  return Math.min(DOT_MAX_S, Math.max(DOT_MIN_S, Math.hypot(to.x - from.x, to.y - from.y) / DOT_SPEED))
}

/** The first of a node's next hops that isn't known to be dead (standbys are listed after the main one). */
export function nextHop(w: World, id: NodeId): NodeId | null {
  for (const t of w.specs[id]?.to ?? []) {
    const s = w.nodes[t]
    if (!s) continue
    if ((s.kind === 'server' || s.kind === 'balancer') && !s.alive && s.detected) continue
    return t
  }
  return null
}

/** Send a request dot from one node's right edge to another node's left edge. */
export function sendRequest(w: World, fromId: NodeId, toId: NodeId, color: string, jitterY = 0, acc = 0, client: Client = 'shopper', write = false, tries = 0, hold?: Hold, done?: boolean): void {
  const a = w.pos[fromId], b = w.pos[toId]
  const from = { x: a.x + EDGE[w.specs[fromId].kind], y: a.y + jitterY }
  const to = { x: b.x - EDGE[w.specs[toId].kind], y: b.y }
  w.dots.push({ from, to, t: 0, dur: travel(from, to), color, kind: 'request', target: toId, source: fromId, acc: acc + (w.specs[toId].netMs ?? 0) / 1000, client, write, tries, hold, ...(done ? { done } : {}) })
}

/** Record a served request and send a (visual-only) reply back to the shoppers. */
export function recordServe(w: World, serverId: NodeId, wait: number, client: Client = 'shopper', write = false): void {
  if (client === 'job') {
    w.jobCounters.done++
    const j = w.nodes[serverId]
    if (j.kind === 'server') j.lastServe = w.now
    return
  }
  if (client === 'bot') {
    w.botCounters.served++
    const b = w.nodes[serverId]
    if (b.kind === 'server') b.lastServe = w.now
    return
  }
  w.events.push({ t: w.now, type: 'serve', wait })
  w.counters.served++
  w.counters.waitSum += wait
  if (write) w.counters.wServed++
  w.recentServes?.push(w.now)
  w.waits?.push(wait)
  const s = w.nodes[serverId] as ServerState
  if (s.kind === 'server') s.lastServe = w.now
  const shop = w.topology.nodes.find(n => n.kind === 'shoppers')
  if (!shop) return
  const a = w.pos[serverId], b = w.pos[shop.id]
  const from = { x: a.x - EDGE[w.specs[serverId].kind], y: a.y + 8 }
  const to = { x: b.x + EDGE.shoppers, y: b.y + 14 }
  w.dots.push({ from, to, t: 0, dur: travel(from, to), color: REPLY_COLOR, kind: 'reply', target: null, source: null })
}

/** Record a dropped request where it was lost; it falls off the screen in red. */
export function recordDrop(w: World, at: Vec, serverId?: NodeId, client: Client = 'shopper', write = false): void {
  if (client === 'bot') w.botCounters.dropped++
  else if (client === 'job') w.jobCounters.expired++
  else {
    w.events.push({ t: w.now, type: 'drop' })
    w.counters.dropped++
    if (write) w.counters.wDropped++
  }
  if (serverId) {
    const s = w.nodes[serverId]
    if (s.kind === 'server') s.lastDrop = w.now
  }
  w.falling.push({ x: at.x, y: at.y, vx: -20 - w.rng.next() * 30, vy: -40, life: 1 })
}

/** A bot request turned away by a rate limiter: a success for the shop, drawn as a grey bounce. */
export function recordBlockedBot(w: World, at: Vec): void {
  w.botCounters.blocked++
  w.falling.push({ x: at.x, y: at.y, vx: -30 - w.rng.next() * 30, vy: -60, life: 0.8, blocked: true })
}

/** A server is on once its boot time has passed (autoscaled servers start off). */
export function serverOn(w: World, id: NodeId): boolean {
  const s = w.nodes[id]
  return s?.kind === 'server' && s.bootAt != null && s.bootAt <= w.now
}

export const RETRY_COLOR = '#f59e0b'

/** A server turned a request away: a shopper may try again later (see NodeSpec.retry); otherwise it fails. */
export function retryOrDrop(w: World, at: Vec, serverId: NodeId, dot: Pick<Dot, 'acc' | 'tries' | 'write' | 'client' | 'done'>): void {
  const shop = w.topology.nodes.find(n => n.kind === 'shoppers')
  const r = shop?.retry, tries = dot.tries ?? 0
  if (!r || (dot.client ?? 'shopper') !== 'shopper' || tries >= r.max) return recordDrop(w, at, serverId, dot.client ?? 'shopper', dot.write === true)
  if (r.budget != null) {
    const cut = w.now - 1
    while (w.recentNew.length && w.recentNew[0] < cut) w.recentNew.shift()
    while (w.recentRetry.length && w.recentRetry[0] < cut) w.recentRetry.shift()
    if (w.recentRetry.length >= r.budget * w.recentNew.length) return recordDrop(w, at, serverId, 'shopper', dot.write === true) // over the retry budget
    w.recentRetry.push(w.now)
  }
  const s = w.nodes[serverId]
  if (s.kind === 'server') s.lastDrop = w.now
  let delay = r.delayS * (r.backoff ? 2 ** tries : 1)
  if (r.jitter) delay *= 0.5 + w.rng.next()
  // the timeout is per attempt, so a retry starts its clock again (its reply time counts only this last attempt)
  w.retries.push({ at: w.now + delay, tries: tries + 1, acc: 0, write: dot.write === true, ...(dot.done ? { done: true } : {}) })
  w.falling.push({ x: at.x, y: at.y, vx: -20 - w.rng.next() * 30, vy: -40, life: 0.6, retry: true })
}

// ------------------------------------------------------------ pools and circuit breakers

/** A server that tracks its calls: it has a pool, a call timeout or a breaker. */
export const guarded = (spec: NodeSpec): boolean => spec.pool != null || spec.callTimeoutS != null || spec.breaker != null

/** Every request that `holderId` has forwarded and is still waiting on: on the way, queued, being worked on, or held back by lag. */
export function eachHeld(w: World, holderId: NodeId, fn: (h: Hold) => void): void {
  for (const d of w.dots) if (d.hold?.id === holderId) fn(d.hold)
  for (const n of Object.values(w.nodes)) {
    if (n.kind !== 'server') continue
    for (const q of n.queue) if (q.hold?.id === holderId) fn(q.hold)
    if (n.busy?.hold?.id === holderId) fn(n.busy.hold)
    for (const l of n.lagging) if (l.hold?.id === holderId) fn(l.hold)
  }
}

/** Requests in progress at a server with a pool: its own queue and work, plus calls it is still waiting on. */
export function poolUsed(w: World, id: NodeId): number {
  const s = w.nodes[id] as ServerState
  let held = 0
  eachHeld(w, id, h => { if (!h.dead) held++ })
  return (s.queue.length + (s.busy ? 1 : 0) + held) * REQ_PER_DOT
}

/** May this server forward a request now? An open breaker says no; a half-open one lets a single trial through. */
export function callPermit(w: World, id: NodeId): 'go' | 'trial' | 'blocked' {
  const b = w.specs[id].breaker, g = (w.nodes[id] as ServerState).guard
  if (!b || g.state === 'closed') return 'go'
  if (g.state === 'open') return 'blocked'
  if (g.trial) return 'blocked'
  g.trial = true
  g.trialAt = w.now
  return 'trial'
}

/** A forwarded request timed out (or came back too late): count it, and open the breaker when there have been too many. */
export function breakerFail(w: World, id: NodeId, hold?: Hold): void {
  const b = w.specs[id]?.breaker, s = w.nodes[id]
  if (!b || s?.kind !== 'server') return
  const g = s.guard
  if (g.state === 'open') return
  if (g.state === 'half') {
    if (!hold?.trial) return // only the trial request decides
    g.state = 'open'
    g.openedAt = w.now
    return
  }
  g.fails.push(w.now)
  while (g.fails.length && g.fails[0] < w.now - b.windowS) g.fails.shift()
  if (g.fails.length >= b.failures) { g.state = 'open'; g.openedAt = w.now; g.fails.length = 0 }
}

/** A forwarded request was answered in time: the trial request closes a half-open breaker. */
export function holdDone(w: World, hold: Hold): void {
  const s = w.nodes[hold.id]
  if (s?.kind !== 'server' || s.guard.state !== 'half' || !hold.trial) return
  s.guard.state = 'closed'
  s.guard.fails.length = 0
}

import { HEALTH_DETECT_S, NET_MS, REQ_PER_DOT, STATS_WINDOW_S, STEP } from './constants'
import { createRng } from './rng'
import { layout } from './layout'
import { BLOCKS } from './blocks'
import { BOT_COLOR, IN_COLOR, RETRY_COLOR, nextHop, recordDrop, sendRequest } from './ops'
import type { CaseEvent, LiveStats, NodeId, NodeSpec, NodeState, ServerState, Topology, World } from './types'

export function createWorld(t: Topology, seed: number, scheduled: CaseEvent[] = []): World {
  const specs: Record<NodeId, NodeSpec> = {}
  const nodes: Record<NodeId, NodeState> = {}
  for (const n of t.nodes) {
    specs[n.id] = n
    nodes[n.id] = BLOCKS[n.kind].create(n)
  }
  // an autoscaled group starts with only its always-on servers
  for (const n of t.nodes) if (n.autoscale) (n.to ?? []).slice(n.autoscale.min).forEach(id => { const s = nodes[id]; if (s?.kind === 'server') s.bootAt = null })
  return {
    now: 0, rng: createRng(seed), topology: t, specs, pos: layout(t), nodes,
    dots: [], falling: [], events: [], spareSec: 0, counters: { served: 0, dropped: 0, waitSum: 0, lost: 0, dup: 0, wServed: 0, wDropped: 0 },
    waits: null,
    recentServes: t.nodes.some(n => n.copies?.length) ? [] : null,
    traffic: 0, nextSpawn: Infinity, scheduled: [...scheduled].sort((a, b) => a.at - b.at),
    botTraffic: 0, botClients: 1, nextBotSpawn: Infinity,
    shopperPerClient: t.nodes.find(n => n.kind === 'shoppers')?.perClient ?? 3,
    writeShare: t.nodes.find(n => n.kind === 'shoppers')?.writeShare ?? 0, writeCredit: 0,
    retries: [], retriesSent: 0, recentNew: [], recentRetry: [],
    botCounters: { served: 0, dropped: 0, blocked: 0 },
    jobCounters: { done: 0, expired: 0 },
  }
}

/** Bot traffic only runs when the topology has a bot. */
export function setBots(w: World, reqPerSec: number, clients = 1): void {
  if (!w.topology.nodes.some(n => n.kind === 'bots')) reqPerSec = 0
  w.botClients = Math.max(1, clients)
  if (reqPerSec === w.botTraffic) return
  w.nextBotSpawn = nextAfterChange(w, w.nextBotSpawn, w.botTraffic, reqPerSec)
  w.botTraffic = reqPerSec
}

/** A world as a lesson shows it: bots (if any) start at the rate the topology gives them. */
export function createShownWorld(t: Topology, seed: number, scheduled: CaseEvent[] = []): World {
  const w = createWorld(t, seed, scheduled)
  const bot = t.nodes.find(n => n.kind === 'bots')
  if (bot?.rate) setBots(w, bot.rate, bot.clients)
  return w
}

/** Gap to the next dot: the time REQ_PER_DOT requests take to arrive at this rate, so dots are as bursty as real requests, not 50x more. */
const dotGap = (w: World, reqPerSec: number) => w.rng.gamma(REQ_PER_DOT, reqPerSec)

/**
 * The next dot's time after the rate changes from `old` to `now`. A Gamma gap has memory, so it is never redrawn mid-gap
 * (traffic that changes every frame would then never arrive): the time still to wait is stretched to the new rate.
 */
function nextAfterChange(w: World, next: number, old: number, now: number): number {
  if (now <= 0) return Infinity
  if (old <= 0 || !Number.isFinite(next)) return w.now + dotGap(w, now)
  return w.now + Math.max(0, next - w.now) * (old / now)
}

export function setTraffic(w: World, reqPerSec: number): void {
  if (reqPerSec === w.traffic) return
  w.nextSpawn = nextAfterChange(w, w.nextSpawn, w.traffic, reqPerSec)
  w.traffic = reqPerSec
}

export function killNode(w: World, id: NodeId): void {
  const s = w.nodes[id]
  if (!s || (s.kind !== 'server' && s.kind !== 'balancer') || !s.alive) return
  s.alive = false
  s.killedAt = w.now
  loseUncopied(w, id)
  if (s.kind === 'server') {
    s.queue.length = 0
    s.busy = null
    s.lagging.length = 0
  }
}

/** A database with copies died: the copy that takes over is missing whatever it hadn't caught up on. */
function loseUncopied(w: World, id: NodeId): void {
  const copies = w.specs[id].copies
  if (!copies?.length || !w.recentServes) return
  const next = copies.find(c => { const s = w.nodes[c]; return s?.kind === 'server' && s.alive })
  const lag = next ? (w.specs[next].lagS ?? 0) : 0
  if (lag <= 0) return
  const lost = w.recentServes.filter(t => t > w.now - lag).length
  w.counters.lost += lost
  const p = w.pos[id]
  for (let i = 0; i < Math.min(lost, 24); i++) w.falling.push({ x: p.x + (i % 6) * 6 - 15, y: p.y - 10 + (i % 4) * 5, vx: -30 + (i % 7) * 10, vy: -70 - (i % 5) * 12, life: 1.4 })
}

function servers(w: World): [NodeId, ServerState][] {
  return w.topology.nodes.filter(n => n.kind === 'server').map(n => [n.id, w.nodes[n.id] as ServerState])
}

function fire(w: World, e: CaseEvent): void {
  if (e.kind === 'kill') return killNode(w, e.node)
  if (e.kind === 'lag') {
    const s = w.nodes[e.node]
    if (s?.kind === 'server') { s.lag = e.s; s.lagAt = w.now }
    return
  }
  if (e.kind === 'flush') {
    const c = w.nodes[e.node]
    const share = (e.tag != null ? w.specs[e.node]?.lose?.[e.tag] : undefined) ?? e.share
    if (c?.kind === 'cache' && !(e.crash && w.specs[e.node].replica)) c.cold = { at: w.now, share, holdS: e.holdS, refillS: e.refillS, dup: e.dup }
    return
  }
  if (e.kind === 'revive') {
    const s = w.nodes[e.node]
    if (s && (s.kind === 'server' || s.kind === 'balancer')) Object.assign(s, { alive: true, killedAt: null, detected: false })
    return
  }
  let best: [NodeId, ServerState] | null = null
  for (const entry of servers(w)) if (entry[1].alive && (!best || entry[1].capacity > best[1].capacity)) best = entry
  if (best) killNode(w, best[0])
}

function spawn(w: World): void {
  const shop = w.topology.nodes.find(n => n.kind === 'shoppers')
  const target = shop ? nextHop(w, shop.id) : null
  if (shop && !target && shop.to?.length) {
    // every way in is down: the request fails at the door
    const p = w.pos[shop.id]
    return recordDrop(w, { x: p.x + 50, y: p.y })
  }
  if (!shop || !target || !w.specs[target]) return
  const color = w.specs[target].kind === 'server' ? (w.specs[target].color ?? IN_COLOR) : IN_COLOR
  let write = false
  if (w.writeShare > 0) {
    w.writeCredit += w.writeShare
    if (w.writeCredit >= 1 - 1e-9) { w.writeCredit -= 1; write = true }
  }
  if (shop.retry?.budget != null) w.recentNew.push(w.now)
  sendRequest(w, shop.id, target, color, (w.rng.next() - 0.5) * 18, 0, 'shopper', write)
}

function spawnBot(w: World): void {
  const bot = w.topology.nodes.find(n => n.kind === 'bots')
  const target = bot ? nextHop(w, bot.id) : null
  if (!bot || !target || !w.specs[target]) return
  sendRequest(w, bot.id, target, BOT_COLOR, (w.rng.next() - 0.5) * 18, 0, 'bot')
}

/**
 * Let this step's arrivals in by when they really arrived, earliest first. Shopper dots are created before bot dots each step,
 * so without this a shopper always took a freed queue slot ahead of a bot. Ties are broken at random, only when bots are mixed in
 * (so worlds without bots step exactly as before).
 */
function fairOrder(w: World, arrived: World['dots']): void {
  if (arrived.length < 2 || !arrived.some(d => d.client === 'bot')) return
  for (let i = arrived.length - 1; i > 0; i--) {
    const j = Math.floor(w.rng.next() * (i + 1))
    ;[arrived[i], arrived[j]] = [arrived[j], arrived[i]]
  }
  const late = (d: World['dots'][number]) => (d.t - 1) * d.dur // how long ago it arrived, within this step
  arrived.sort((a, b) => late(b) - late(a))
}

/** Advance the world by exactly one STEP. */
export function stepWorld(w: World): void {
  w.now += STEP
  let guard = 0
  while (w.nextSpawn <= w.now && guard++ < 500) {
    spawn(w)
    w.nextSpawn = w.traffic > 0 ? w.nextSpawn + dotGap(w, w.traffic) : Infinity
  }
  guard = 0
  while (w.nextBotSpawn <= w.now && guard++ < 500) {
    spawnBot(w)
    w.nextBotSpawn = w.botTraffic > 0 ? w.nextBotSpawn + dotGap(w, w.botTraffic) : Infinity
  }
  while (w.scheduled.length && w.scheduled[0].at <= w.now) fire(w, w.scheduled.shift()!)
  if (w.retries.length) {
    const due = w.retries.filter(r => r.at <= w.now)
    if (due.length) {
      w.retries = w.retries.filter(r => r.at > w.now)
      const shop = w.topology.nodes.find(n => n.kind === 'shoppers')
      for (const r of due) {
        const target = shop ? nextHop(w, shop.id) : null
        if (!shop || !target) { recordDrop(w, w.pos[shop?.id ?? Object.keys(w.pos)[0]]); continue }
        w.retriesSent++
        sendRequest(w, shop.id, target, RETRY_COLOR, (w.rng.next() - 0.5) * 18, r.acc, 'shopper', r.write, r.tries, undefined, r.done)
      }
    }
  }
  for (const s of Object.values(w.nodes)) {
    if ((s.kind === 'server' || s.kind === 'balancer') && !s.alive && !s.detected && s.killedAt != null && w.now - s.killedAt > HEALTH_DETECT_S) s.detected = true
  }
  for (const n of w.topology.nodes) BLOCKS[n.kind].step?.(w, n.id)
  const arrived = []
  for (const d of w.dots) {
    d.t += STEP / d.dur
    if (d.t >= 1) arrived.push(d)
  }
  w.dots = w.dots.filter(d => d.t < 1)
  fairOrder(w, arrived)
  for (const d of arrived) if (d.target) BLOCKS[w.specs[d.target].kind].receive(w, d.target, d)
  for (const f of w.falling) {
    f.vy += 420 * STEP
    f.x += f.vx * STEP
    f.y += f.vy * STEP
    f.life -= STEP * 1.1
  }
  w.falling = w.falling.filter(f => f.life > 0)
  if (w.recentServes) { const old = w.now - 5; while (w.recentServes.length && w.recentServes[0] < old) w.recentServes.shift() }
  const cut = w.now - STATS_WINDOW_S
  let i = 0
  while (i < w.events.length && w.events[i].t < cut) i++
  if (i) w.events.splice(0, i)
}

export function liveStats(w: World): LiveStats {
  let sv = 0, dr = 0, wait = 0
  const waits: number[] = []
  for (const e of w.events) {
    if (e.type === 'serve') { sv++; wait += e.wait; waits.push(e.wait) } else dr++
  }
  return {
    served: sv * REQ_PER_DOT,
    dropped: dr * REQ_PER_DOT,
    dropPct: sv + dr ? dr / (sv + dr) : 0,
    ms: sv ? (wait / sv) * 1000 + NET_MS : null,
    p95: p95Ms(waits),
    dup: w.counters.dup * REQ_PER_DOT,
    dupRecent: w.counters.dup > 0 && Object.values(w.nodes).some(n => n.kind === 'server' && w.now - n.lastDup < 1.5),
  }
}

/** The reply time (ms) that 95% of these waits (s) beat, network time included. */
export function p95Ms(waits: number[]): number | null {
  if (!waits.length) return null
  const sorted = [...waits].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)] * 1000 + NET_MS
}

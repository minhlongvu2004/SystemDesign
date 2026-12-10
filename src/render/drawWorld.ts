import { RETRY_COLOR } from '../sim/ops'
import { W, H } from '../sim/constants'
import { EDGE } from '../sim/layout'
import type { BalancerState, CacheState, LimiterState, NodeSpec, QueueState, ServerState, World } from '../sim/types'
import { nextHop, poolUsed } from '../sim/ops'
import { hitRateNow } from '../sim/blocks/cache'
import { ejected } from '../sim/blocks/balancer'
import type { Mood } from './mood'
import { drawAreas, RACK_STEP, serverCardWidth } from './drawAreas'
import { breakerSwitch, hashRing, heartbeats, heldPile, holdsTag, noBackupTag, phone, receipts, replyChart, retryPile } from './drawProps'
import { balancerIcon, botIcon, cacheIcon, databaseIcon, face, limiterIcon, line, rackIcon, roundRect, text } from './icons'
import { BALANCER, BANNER_TEXT, BOT, CACHE, LIMITER, QUEUE_CARD, CANVAS_BG, DROP_DOT, FAINT_TEXT, GRID_DOT, HEADING_TEXT, LINK, LINK_BAD, MOODS, QUEUE, SERVER_STATE } from './palette'

export interface DrawView {
  mood: Mood
  reducedMotion: boolean
  /** optional line at the top, e.g. "Hidden case 2: Lunch rush" */
  banner?: string
}

const RULE_NAMES = { rr: 'round robin', random: 'random', least: 'least busy', key: 'by key' } as const
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

export function drawWorld(ctx: CanvasRenderingContext2D, w: World, view: DrawView): void {
  ctx.fillStyle = CANVAS_BG
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = GRID_DOT
  for (let x = 9; x < W; x += 18) for (let y = 9; y < H; y += 18) ctx.fillRect(x, y, 1.4, 1.4)
  drawAreas(ctx, w)
  if (view.banner) text(ctx, view.banner, W / 2, 24, '600 13px Inter', BANNER_TEXT)

  const nodes = w.topology.nodes
  const servers = nodes.filter(n => n.kind === 'server')
  const routed = new Set(nodes.flatMap(n => [...(n.to ?? []), ...(n.writeTo ? [n.writeTo] : [])]))
  drawLinks(ctx, w, nodes, routed)
  heartbeats(ctx, w, view.reducedMotion)
  if (!servers.length) text(ctx, 'Add a server to get started', 620, H / 2, '13px Inter', FAINT_TEXT)

  for (const n of nodes) {
    if (n.kind === 'shoppers') drawShoppers(ctx, w, n, view)
    else if (n.kind === 'balancer') drawBalancer(ctx, w, n)
    else if (n.kind === 'cache') drawCache(ctx, w, n)
    else if (n.kind === 'bots') drawBot(ctx, w, n)
    else if (n.kind === 'limiter') drawLimiter(ctx, w, n)
    else if (n.kind === 'queue') drawQueue(ctx, w, n)
    else drawServer(ctx, w, n, view.reducedMotion)
    if (n.noBackup) noBackupTag(ctx, w.pos[n.id].x + (n.kind === 'balancer' ? 0 : 10), w.pos[n.id].y - (n.kind === 'balancer' ? 52 : 40))
    if (n.tag && (n.kind === 'server' || n.kind === 'database')) {
      const s = w.nodes[n.id] as ServerState, p = w.pos[n.id]
      const dead = !s.alive && n.tag.deadText != null
      holdsTag(ctx, p.x - EDGE.server + serverCardWidth(ctx, s, n), p.y - 40, dead ? n.tag.deadText! : n.tag.text, dead)
    }
  }
  if (w.topology.replyChart) replyChart(ctx, w, 12, 312, 232, 80)

  for (const d of w.dots) {
    const t = Math.min(1, d.t)
    const x = d.from.x + (d.to.x - d.from.x) * t, y = d.from.y + (d.to.y - d.from.y) * t
    ctx.fillStyle = d.color
    if (d.client === 'bot') { ctx.fillRect(x - 3, y - 3, 6, 6); continue }
    ctx.beginPath()
    ctx.arc(x, y, d.kind === 'reply' ? 2.2 : 3.2, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const f of w.falling) {
    ctx.globalAlpha = Math.max(0, f.life)
    if (f.blocked) { ctx.fillStyle = BOT.blocked; ctx.fillRect(f.x - 3, f.y - 3, 6, 6) }
    else { ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2); ctx.fillStyle = f.retry ? RETRY_COLOR : DROP_DOT; ctx.fill() }
    ctx.globalAlpha = 1
  }
  const shop = w.topology.nodes.find(n => n.kind === 'shoppers')
  if (shop?.retry) retryPile(ctx, w, w.pos[shop.id].x, w.pos[shop.id].y - (shop.app ? 66 : 56))
  text(ctx, '1 dot ≈ 50 req/s', 12, H - 12, '500 10.5px "JetBrains Mono"', FAINT_TEXT, 'left')
}

/** A node listed after the first in a non-balancer's next hops is a standby; it's active when traffic now goes to it. */
function standbyState(w: World, id: string): 'no' | 'idle' | 'active' {
  for (const n of w.topology.nodes) {
    if (n.kind === 'balancer') continue
    const i = (n.to ?? []).indexOf(id)
    if (i > 0) return nextHop(w, n.id) === id ? 'active' : 'idle'
  }
  return 'no'
}

function drawLinks(ctx: CanvasRenderingContext2D, w: World, nodes: NodeSpec[], routed: Set<string>): void {
  for (const n of nodes) {
    const a = w.pos[n.id]
    for (const id of n.to ?? []) {
      const b = w.pos[id], target = w.nodes[id]
      if (!b || !target) continue
      const x0 = a.x + EDGE[n.kind] + (n.kind === 'shoppers' ? 9 : -4), x1 = b.x - EDGE[w.specs[id].kind] + (target.kind === 'balancer' ? 4 : 0)
      if (n.kind === 'balancer' && target.kind === 'server') {
        const hot = w.now - target.lastDrop < 0.6
        const out = target.detected || ejected(w, n.id, id)
        ctx.setLineDash(out ? [5, 5] : [])
        line(ctx, out || hot ? LINK_BAD : LINK, 2, () => { ctx.moveTo(x0, a.y); ctx.bezierCurveTo(x0 + 82, a.y, x1 - 90, b.y, x1, b.y) })
        ctx.setLineDash([])
        if (out) text(ctx, target.detected ? 'health check ✖' : 'too slow ✖', (x0 + x1) / 2 + 20, (a.y + b.y) / 2 + 14, '600 11px Inter', '#dc2626')
      } else {
        const failover = (n.to?.length ?? 0) > 1 && n.kind !== 'balancer'
        const live = !failover || nextHop(w, n.id) === id
        ctx.setLineDash(live ? [] : [4, 6])
        line(ctx, LINK, 2, () => { ctx.moveTo(x0, a.y); ctx.lineTo(x1, b.y) })
        ctx.setLineDash([])
        const far = w.specs[id].netMs ?? 0
        if (far >= 50) text(ctx, `🌍 +${far} ms`, (x0 + x1) / 2, (a.y + b.y) / 2 - 12, '600 11px Inter', FAINT_TEXT)
      }
    }
  }
  for (const n of nodes) {
    if (!n.writeTo || !w.pos[n.writeTo]) continue
    const a = w.pos[n.id], b = w.pos[n.writeTo]
    const x0 = a.x + EDGE[n.kind] - 4, x1 = b.x - EDGE[w.specs[n.writeTo].kind]
    line(ctx, LINK, 2, () => { ctx.moveTo(x0, a.y); ctx.bezierCurveTo(x0 + 90, a.y, x1 - 90, b.y, x1, b.y) })
    if (n.breaker) breakerSwitch(ctx, (x0 + x1) / 2, (a.y + b.y) / 2, (w.nodes[n.id] as ServerState).guard)
    else text(ctx, 'writes', (x0 + x1) / 2, (a.y + b.y) / 2 - 10, '600 11px Inter', FAINT_TEXT)
  }
  // an async copy trails the main database: a dashed link that isn't a request path
  for (const n of nodes) {
    if (!n.copies) continue
    const a = w.pos[n.id], alive = (w.nodes[n.id] as ServerState).alive
    for (const id of n.copies) {
      const lag = w.specs[id]?.lagS ?? 0, b = w.pos[id]
      if (lag <= 0 || !b) continue
      const x0 = a.x + EDGE[n.kind] - 4, x1 = b.x - EDGE[w.specs[id].kind]
      ctx.setLineDash([3, 5])
      line(ctx, alive ? '#d97706' : LINK, 1.6, () => { ctx.moveTo(x0, a.y + 8); ctx.lineTo(x1, b.y + 8) })
      ctx.setLineDash([])
      // top right of the copy's card, clear of its zone's label
      text(ctx, `⟳ ${lag} s behind`, x1 + 150, b.y - 38, '600 10.5px Inter', alive ? '#b45309' : FAINT_TEXT, 'right')
    }
  }
  for (const n of nodes) {
    if (n.kind === 'server' && !routed.has(n.id)) text(ctx, 'no route here', w.pos[n.id].x - EDGE.server - 70, w.pos[n.id].y, '12px Inter', FAINT_TEXT)
  }
}

function drawShoppers(ctx: CanvasRenderingContext2D, w: World, n: NodeSpec, view: DrawView): void {
  const p = w.pos[n.id], M = MOODS[view.mood]
  const shake = view.mood === 2 && !view.reducedMotion ? Math.sin(w.now * 38) * 1.3 : 0
  if (n.app) return phone(ctx, w, n, view.mood, shake, fmt(w.traffic) + ' req/s')
  roundRect(ctx, p.x - 54, p.y - 52, 108, 104, 18, M.fill, M.stroke, 1.4)
  face(ctx, p.x + shake, p.y - 12, view.mood, M.c)
  text(ctx, fmt(w.traffic) + ' req/s', p.x, p.y + 32, '600 11px "JetBrains Mono"', M.text)
  text(ctx, n.label, p.x, p.y + 68, '600 13px Inter', HEADING_TEXT)
  text(ctx, M.word, p.x, p.y + 85, '600 12px Inter', M.text)
}

function drawBalancer(ctx: CanvasRenderingContext2D, w: World, n: NodeSpec): void {
  const p = w.pos[n.id], b = w.nodes[n.id] as BalancerState, sb = standbyState(w, n.id)
  const dead = !b.alive
  roundRect(ctx, p.x - 48, p.y - 38, 96, 76, 16, dead ? SERVER_STATE.dead.fill : BALANCER.fill, dead ? SERVER_STATE.dead.stroke : BALANCER.stroke, 1.2)
  balancerIcon(ctx, p.x, p.y, dead ? SERVER_STATE.dead.icon : BALANCER.icon)
  text(ctx, n.title ?? (n.rule === 'key' && !n.sticky ? 'Router' : 'Balancer'), p.x, p.y + 20, '600 13px Inter', dead ? SERVER_STATE.dead.text : BALANCER.text)
  const sub = dead ? '✖ down' : sb === 'active' ? 'standby · active' : sb === 'idle' ? 'standby' : (n.sticky ? 'sticky sessions' : RULE_NAMES[n.rule ?? 'rr']) + (n.autoscale ? ' · autoscaling' : '')
  text(ctx, sub, p.x, p.y + 52, '11.5px Inter', dead ? SERVER_STATE.dead.text : BALANCER.sub)
}

function drawBot(ctx: CanvasRenderingContext2D, w: World, n: NodeSpec): void {
  const p = w.pos[n.id]
  roundRect(ctx, p.x - 54, p.y - 44, 108, 88, 18, BOT.fill, BOT.stroke, 1.4)
  botIcon(ctx, p.x, p.y - 14, BOT.icon)
  text(ctx, fmt(w.botTraffic) + ' req/s', p.x, p.y + 18, '600 11px "JetBrains Mono"', BOT.text)
  text(ctx, w.botClients > 1 ? `${w.botClients} bots` : n.label, p.x, p.y + 34, '600 12px Inter', BOT.text)
}

function drawLimiter(ctx: CanvasRenderingContext2D, w: World, n: NodeSpec): void {
  const p = w.pos[n.id], l = w.nodes[n.id] as LimiterState
  const flash = w.now - l.lastBlock < 0.12
  roundRect(ctx, p.x - 52, p.y - 38, 104, 76, 16, LIMITER.fill, flash ? LIMITER.icon : LIMITER.stroke, flash ? 1.8 : 1.2)
  limiterIcon(ctx, p.x, p.y - 12, LIMITER.icon)
  text(ctx, n.label, p.x, p.y + 16, '600 12.5px Inter', LIMITER.text)
  text(ctx, `${fmt(l.limit)} req/s each`, p.x, p.y + 52, '11.5px Inter', LIMITER.sub)
}

function drawQueue(ctx: CanvasRenderingContext2D, w: World, n: NodeSpec): void {
  const p = w.pos[n.id], q = w.nodes[n.id] as QueueState
  const hot = w.now - q.lastDrop < 0.6
  const fill = q.jobs.length / q.capacity
  roundRect(ctx, p.x - 56, p.y - 40, 112, 80, 14, hot ? SERVER_STATE.hot.fill : QUEUE_CARD.fill, hot ? SERVER_STATE.hot.stroke : QUEUE_CARD.stroke, 1.2)
  // a tray of slots that fills from the left
  const slots = 10
  for (let k = 0; k < slots; k++) {
    const on = fill > k / slots
    roundRect(ctx, p.x - 44 + k * 9, p.y - 26, 7, 16, 2, on ? (fill > 0.8 ? QUEUE.high : fill > 0.5 ? QUEUE.mid : QUEUE_CARD.icon) : QUEUE.empty)
  }
  text(ctx, n.label, p.x, p.y + 6, '600 12.5px Inter', QUEUE_CARD.text)
  text(ctx, `${fmt(q.jobs.length * 50)} waiting`, p.x, p.y + 24, '11px Inter', hot ? SERVER_STATE.hot.text : QUEUE_CARD.sub)
}

function drawCache(ctx: CanvasRenderingContext2D, w: World, n: NodeSpec): void {
  const p = w.pos[n.id], c = w.nodes[n.id] as CacheState
  const flash = w.now - c.lastHit < 0.12
  ctx.font = '600 13px Inter'
  const half = Math.max(46, ctx.measureText(n.label).width / 2 + 10)
  roundRect(ctx, p.x - half, p.y - 38, half * 2, 76, 16, CACHE.fill, flash ? CACHE.icon : CACHE.stroke, flash ? 1.8 : 1.2)
  cacheIcon(ctx, p.x, p.y - 12, CACHE.icon)
  text(ctx, n.label, p.x, p.y + 14, '600 13px Inter', CACHE.text)
  const now = c.cold ? hitRateNow(w, n.id) : c.hitRate
  // a gauge of how much it answers right now: it drains when items go missing and fills back up as they're fetched again
  roundRect(ctx, p.x - 32, p.y + 25, 64, 5, 2.5, '#cffafe')
  roundRect(ctx, p.x - 32, p.y + 25, 64 * now, 5, 2.5, c.cold ? DROP_DOT : CACHE.icon)
  // the share of keys that moved: what the lose event took, out of everything the cache answers (not what's still missing)
  if (n.ring) hashRing(ctx, p.x, p.y - 82, n.ring.nodes, n.ring.scheme, c.cold && c.hitRate > 0 ? c.cold.share / c.hitRate : 0)
  text(ctx, `${Math.round(now * 100)}% hits${c.cold ? ' · refilling' : ''}${n.replica && !c.cold ? ' · replica' : ''}`, p.x, p.y + 52, '11.5px Inter', c.cold ? DROP_DOT : CACHE.sub)
}

function drawServer(ctx: CanvasRenderingContext2D, w: World, n: NodeSpec, reducedMotion: boolean): void {
  const s = w.nodes[n.id] as ServerState, p = w.pos[n.id]
  const x = p.x - EDGE.server, y = p.y, wd = serverCardWidth(ctx, s, n)
  const racks = n.racks ?? 1, tx = x + 40 + (racks - 1) * RACK_STEP
  const hot = w.now - s.lastDrop < 0.6
  const idle = w.now - s.lastServe > 1 && !s.queue.length && !s.busy
  let st: (typeof SERVER_STATE)[keyof typeof SERVER_STATE] = SERVER_STATE.healthy
  // a server with a pool shows how many of its worker slots are taken (waiting on a part further down counts), and its breaker
  const poolFrac = n.pool != null ? Math.min(1, poolUsed(w, n.id) / n.pool) : null
  let sub = poolFrac != null ? `slots ${Math.round(poolFrac * 100)}% taken` : `busy ${Math.round(s.util * 100)}%`
  if (!s.alive) { st = SERVER_STATE.dead; sub = s.detected ? '✖ down (skipped)' : '✖ crashed' }
  else if (s.bootAt == null) { st = SERVER_STATE.idle; sub = 'off · spare' }
  else if (s.bootAt > w.now) { st = SERVER_STATE.idle; sub = `starting… ${Math.ceil(s.bootAt - w.now)}s` }
  else if (hot) { st = SERVER_STATE.hot; sub = poolFrac != null ? 'out of slots!' : 'overloaded!' }
  else if (idle) { st = SERVER_STATE.idle; sub = standbyState(w, n.id) === 'no' ? 'idle' : 'standby' }
  else if (s.util > 0.85 || (poolFrac ?? 0) > 0.85) st = SERVER_STATE.busy
  if (s.alive && w.now - s.lastDup < 0.8) { st = SERVER_STATE.hot; sub = '💸 charged twice!' }
  else if (s.alive && s.lag > 0 && !hot) { st = SERVER_STATE.busy; sub = s.lag >= 5 ? '⏳ hanging' : `🐢 +${fmt(s.lag * 1000)} ms slow` }
  if (s.alive && n.breaker && !hot) {
    if (s.guard.state === 'open') sub = '⚡ breaker open'
    else if (s.guard.state === 'half') sub = '⚡ breaker testing…'
  }

  // a spare that's switched off is only an outline; one starting up fills in as it boots
  const spare = s.alive && s.bootAt == null, booting = s.alive && s.bootAt != null && s.bootAt > w.now
  if (spare) ctx.setLineDash([5, 4])
  roundRect(ctx, x, y - 26, wd, 52, 12, spare ? 'rgba(255,255,255,0.7)' : st.fill, spare ? '#cbd5e1' : st.stroke, 1.2)
  ctx.setLineDash([])
  if (spare) ctx.globalAlpha = 0.45
  for (let k = 0; k < racks; k++) {
    if (n.kind === 'database') databaseIcon(ctx, x + 12 + k * RACK_STEP, y, st.icon)
    else rackIcon(ctx, x + 12 + k * RACK_STEP, y, st.icon)
  }
  ctx.fillStyle = s.alive ? (n.color ?? '#3b82f6') : '#cbd5e1'
  ctx.beginPath(); ctx.arc(tx + 4, y - 8, 3.5, 0, Math.PI * 2); ctx.fill()
  text(ctx, n.label, tx + 12, y - 8, '600 12.5px Inter', st.text, 'left')
  ctx.globalAlpha = 1
  const barW = wd - (tx - x) - 14
  if (poolFrac != null) {
    // a pool is a row of worker slots: each one holds a request until the part further down answers
    const seats = 12, gap = 2, sw = (barW - gap * (seats - 1)) / seats, taken = Math.round(poolFrac * seats)
    for (let k = 0; k < seats; k++) roundRect(ctx, tx + k * (sw + gap), y + 2, sw, 7, 1.5, s.alive && k < taken ? st.bar : st.track)
  } else {
    roundRect(ctx, tx, y + 3, barW, 5, 2.5, st.track)
    const bootS = booting ? bootSeconds(w, n.id) : 0
    const fill = booting ? 1 - (s.bootAt! - w.now) / bootS : s.util
    if (s.alive && !spare) roundRect(ctx, tx, y + 3, barW * Math.max(0, Math.min(1, fill)), 5, 2.5, booting ? '#94a3b8' : st.bar)
  }
  text(ctx, sub, tx, y + 17, '10.5px Inter', st.text, 'left')
  if (n.receipts) receipts(ctx, w, n.id, x + 6, y + 42, wd - 12)
  if (w.topology.heldPile && s.alive && s.lagging.length) heldPile(ctx, x + wd + 12, y, s.lagging.length)
  if (hot && s.alive) {
    ctx.globalAlpha = reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(w.now * 10)
    ctx.beginPath(); ctx.arc(x + wd - 2, y - 24, 9, 0, Math.PI * 2); ctx.fillStyle = '#ef4444'; ctx.fill()
    text(ctx, '!', x + wd - 2, y - 23.5, '800 12px Inter', '#ffffff')
    ctx.globalAlpha = 1
  }
  if (!s.alive) return
  const slot = wd / s.qmax, q = s.queue.length
  for (let k = 0; k < s.qmax; k++) {
    ctx.fillStyle = k < q ? (q > s.qmax * 0.7 ? QUEUE.high : q > s.qmax * 0.35 ? QUEUE.mid : QUEUE.low) : QUEUE.empty
    ctx.fillRect(x + k * slot + 1, y + 30, slot - 2, 3)
  }
}

/** How long a spare server takes to start: its autoscaling balancer's bootS. */
function bootSeconds(w: World, id: string): number {
  const lb = w.topology.nodes.find(n => n.autoscale && n.to?.includes(id))
  return lb?.autoscale?.bootS ?? 1
}

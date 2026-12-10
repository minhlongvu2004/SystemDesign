/** Small lesson props drawn on top of the parts: a breaker switch, a receipt slip, a phone, a retry pile, heartbeats, a "no backup" tag. */
import type { BreakerState, NodeSpec, ServerState, World } from '../sim/types'
import { face, line, roundRect, text } from './icons'
import type { Mood } from './mood'
import { MOODS } from './palette'
import { RETRY_COLOR } from '../sim/ops'
import { NET_MS } from '../sim/constants'
import { p95Ms } from '../sim/world'

type Ctx = CanvasRenderingContext2D

const SWITCH = {
  closed: { color: '#16a34a', angle: 0, word: 'breaker closed' },
  half: { color: '#d97706', angle: -0.45, word: 'breaker testing' },
  open: { color: '#dc2626', angle: -1, word: 'breaker OPEN' },
} as const

/** A knife switch on a line: flat when closed (calls go through), raised when open (calls fail at once). */
export function breakerSwitch(ctx: Ctx, x: number, y: number, guard: BreakerState): void {
  const s = SWITCH[guard.state]
  roundRect(ctx, x - 26, y - 12, 52, 24, 12, '#ffffff', s.color, 1.4)
  for (const dx of [-13, 13]) { ctx.beginPath(); ctx.arc(x + dx, y, 3.2, 0, Math.PI * 2); ctx.fillStyle = s.color; ctx.fill() }
  line(ctx, s.color, 3, () => { ctx.moveTo(x - 13, y); ctx.lineTo(x - 13 + 26 * Math.cos(s.angle), y + 26 * Math.sin(s.angle)) })
  text(ctx, s.word, x, y + 22, '700 10.5px Inter', s.color)
}

interface Slip { lastServe: number; lastDup: number; lastAt: number; order: number; lines: { order: number; dup: boolean }[] }
const slips = new WeakMap<World, Map<string, Slip>>()

/** A till receipt under a payment server: each charge prints a line; one carried out twice prints again in red. */
export function receipts(ctx: Ctx, w: World, id: string, x: number, y: number, wd: number): void {
  const s = w.nodes[id] as ServerState
  const byWorld = slips.get(w) ?? new Map<string, Slip>()
  slips.set(w, byWorld)
  const slip = byWorld.get(id) ?? { lastServe: s.lastServe, lastDup: s.lastDup, lastAt: -1, order: 1040, lines: [] }
  byWorld.set(id, slip)
  // at most one line every 0.3 s, so a storm of double charges stays readable; each is a different order charged twice
  if (w.now - slip.lastAt >= 0.3) {
    if (s.lastDup > slip.lastDup) {
      slip.lastDup = s.lastDup
      slip.lastAt = w.now
      slip.lines.push({ order: ++slip.order, dup: true })
    } else if (s.lastServe > slip.lastServe) {
      slip.lastServe = s.lastServe
      slip.lastAt = w.now
      slip.lines.push({ order: ++slip.order, dup: false })
    }
  }
  slip.lines = slip.lines.slice(-4)
  const h = 30 + 15 * 4
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + wd, y)
  ctx.lineTo(x + wd, y + h)
  for (let k = wd; k > 0; k -= 10) { ctx.lineTo(x + k - 5, y + h + 5); ctx.lineTo(x + k - 10, y + h) }
  ctx.closePath()
  ctx.fillStyle = '#fffdf7'; ctx.fill()
  ctx.lineWidth = 1; ctx.strokeStyle = '#e7dcc4'; ctx.stroke()
  text(ctx, 'RECEIPTS', x + wd / 2, y + 12, '700 10px "JetBrains Mono"', '#8a7a5c')
  slip.lines.forEach((l, i) => {
    const ly = y + 30 + i * 15
    if (l.dup) {
      roundRect(ctx, x + 4, ly - 7, wd - 8, 14, 3, '#fee2e2')
      text(ctx, `#${l.order} CHARGED TWICE`, x + 7, ly, '700 10px "JetBrains Mono"', '#b91c1c', 'left')
    } else text(ctx, `#${l.order} charged ✓`, x + 7, ly, '500 10px "JetBrains Mono"', '#57534e', 'left')
  })
}

/** Shoppers using an app: a phone with the shopper's face on its screen. */
export function phone(ctx: Ctx, w: World, n: NodeSpec, mood: Mood, shake: number, traffic: string): void {
  const p = w.pos[n.id], M = MOODS[mood]
  roundRect(ctx, p.x - 44, p.y - 62, 88, 122, 16, '#1e293b')
  roundRect(ctx, p.x - 39, p.y - 54, 78, 104, 10, M.fill)
  roundRect(ctx, p.x - 12, p.y - 59, 24, 3, 1.5, '#475569')
  face(ctx, p.x + shake, p.y - 20, mood, M.c)
  text(ctx, traffic, p.x, p.y + 22, '600 11px "JetBrains Mono"', M.text)
  roundRect(ctx, p.x - 14, p.y + 53, 28, 3, 1.5, '#64748b')
  text(ctx, n.label, p.x, p.y + 76, '600 13px Inter', '#1a2638')
  text(ctx, M.word, p.x, p.y + 93, '600 12px Inter', M.text)
}

/** Requests waiting to be tried again, piled above the shoppers: one amber dot each. */
export function retryPile(ctx: Ctx, w: World, x: number, top: number): void {
  const n = w.retries.length
  const shown = Math.min(n, 40), perRow = 10
  for (let i = 0; i < shown; i++) {
    const row = Math.floor(i / perRow), col = i % perRow
    ctx.beginPath(); ctx.arc(x - 36 + col * 8, top - 6 - row * 8, 3, 0, Math.PI * 2); ctx.fillStyle = RETRY_COLOR; ctx.fill()
  }
  const rows = Math.ceil(shown / perRow)
  if (n) text(ctx, `↻ ${n} retrying${n > shown ? '…' : ''}`, x, top - 14 - Math.max(rows, 1) * 8, '600 11px Inter', RETRY_COLOR)
}

// [above centre, below centre]: clear of each card, and of a balancer's rule label
const HALF_H: Record<string, [number, number]> = { balancer: [38, 62], server: [26, 34], database: [26, 34] }

/** A beating heart between a main part and its standby. When the main one dies the beat stops (the standby's own card shows it taking over). */
export function heartbeats(ctx: Ctx, w: World, reducedMotion: boolean): void {
  const seen = new Set<string>()
  for (const n of w.topology.nodes) {
    if (!n.heartbeat || n.kind === 'balancer' || (n.to?.length ?? 0) < 2) continue
    const [a, b] = n.to!
    const key = `${a}|${b}`
    if (seen.has(key)) continue
    seen.add(key)
    const pa = w.pos[a], pb = w.pos[b], ka = w.specs[a]?.kind, kb = w.specs[b]?.kind
    if (!pa || !pb || !ka || !kb) continue
    const ax = ka === 'balancer' ? pa.x : pa.x - 30, bx = kb === 'balancer' ? pb.x : pb.x - 30
    const y0 = pa.y + (HALF_H[ka]?.[1] ?? 30), y1 = pb.y - (HALF_H[kb]?.[0] ?? 30)
    const alive = (w.nodes[a] as { alive: boolean }).alive
    ctx.setLineDash(alive ? [] : [3, 4])
    line(ctx, alive ? '#f9a8d4' : '#cbd5e1', 1.6, () => { ctx.moveTo(ax, y0); ctx.lineTo(bx, y1) })
    ctx.setLineDash([])
    const mx = (ax + bx) / 2, my = (y0 + y1) / 2
    if (alive) {
      const beat = reducedMotion ? 0 : Math.max(0, Math.sin(w.now * Math.PI * 2.2)) ** 6
      heart(ctx, mx, my, 1 + 0.35 * beat)
      text(ctx, 'heartbeat', mx + 12, my, '600 10.5px Inter', '#be185d', 'left')
    } else text(ctx, '✖ no heartbeat', mx + 6, my, '700 10.5px Inter', '#dc2626', 'left')
  }
}

function heart(ctx: Ctx, x: number, y: number, k: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(k, k)
  ctx.beginPath()
  ctx.moveTo(0, 4)
  ctx.bezierCurveTo(-7, -1, -5, -7, 0, -3.5)
  ctx.bezierCurveTo(5, -7, 7, -1, 0, 4)
  ctx.fillStyle = '#ec4899'
  ctx.fill()
  ctx.restore()
}

/** A small warning tag above a part that nothing would replace. */
export function noBackupTag(ctx: Ctx, x: number, y: number): void {
  roundRect(ctx, x - 42, y - 9, 84, 18, 9, '#fff1f2', '#fda4af', 1)
  text(ctx, '⚠ no backup', x, y, '700 10.5px Inter', '#be123c')
}

/** A tag above a card's right edge: what the part holds. Red once the part has died. */
export function holdsTag(ctx: Ctx, right: number, y: number, label: string, dead: boolean): void {
  ctx.font = '700 10.5px Inter'
  const tw = ctx.measureText(label).width + 16
  roundRect(ctx, right - tw, y - 9, tw, 18, 9, dead ? '#fff1f2' : '#f5f3ff', dead ? '#fda4af' : '#ddd6fe', 1)
  text(ctx, label, right - tw / 2, y, '700 10.5px Inter', dead ? '#be123c' : '#5b21b6')
}

/** Answers a slow server is holding back, piled beside its card: one grey dot each. */
export function heldPile(ctx: Ctx, x: number, y: number, n: number): void {
  const shown = Math.min(n, 24), perCol = 6
  for (let i = 0; i < shown; i++) {
    ctx.beginPath(); ctx.arc(x + Math.floor(i / perCol) * 7, y - 15 + (i % perCol) * 6, 2.6, 0, Math.PI * 2); ctx.fillStyle = '#94a3b8'; ctx.fill()
  }
  if (n) text(ctx, `⏳ ${n * 50} held`, x - 4, y + 26, '600 10.5px Inter', '#64748b', 'left')
}

const BIN_MS = 50, BINS = 12

/** Reply times of the last second (the stats window) as bars (50 ms each, the last one is "600+"), with a line where the slowest 5% start. */
export function replyChart(ctx: Ctx, w: World, x: number, y: number, wd: number, ht: number): void {
  const ms = w.events.flatMap(e => (e.type === 'serve' ? [e.wait * 1000 + NET_MS] : []))
  roundRect(ctx, x, y, wd, ht, 10, '#ffffff', '#e2e8f0', 1)
  text(ctx, 'REPLY TIMES', x + 10, y + 12, '700 9.5px Inter', '#64748b', 'left')
  const bins = Array<number>(BINS).fill(0)
  for (const m of ms) bins[Math.min(BINS - 1, Math.floor(m / BIN_MS))]++
  const top = Math.max(1, ...bins), bx = x + 10, bw = (wd - 20) / BINS, base = y + ht - 18
  bins.forEach((c, i) => {
    const h = (c / top) * (ht - 42)
    if (c) roundRect(ctx, bx + i * bw + 1, base - h, bw - 2, h, 2, i * BIN_MS >= 300 ? '#f59e0b' : '#94a3b8')
  })
  text(ctx, '0', bx, base + 9, '9.5px Inter', '#94a3b8', 'left')
  text(ctx, '600+ ms', bx + wd - 20, base + 9, '9.5px Inter', '#94a3b8', 'right')
  const p95 = p95Ms(ms.map(m => (m - NET_MS) / 1000))
  if (p95 == null) return
  const px = bx + Math.min(BINS, p95 / BIN_MS) * bw
  ctx.setLineDash([3, 3])
  line(ctx, '#dc2626', 1.4, () => { ctx.moveTo(px, y + 22); ctx.lineTo(px, base) })
  ctx.setLineDash([])
  text(ctx, `slowest 5%: ${Math.round(p95)} ms+`, x + wd - 10, y + 12, '700 9.5px Inter', '#dc2626', 'right')
}

/** How a cache spreads keys over its nodes, above its card: `mod` buckets, or a hash ring (with virtual nodes, each node appears
 *  several times around it). While keys that moved are being fetched again, that share lights up red. */
export function hashRing(ctx: Ctx, cx: number, cy: number, nodes: number, scheme: 'mod' | 'ring' | 'vnodes', moved: number): void {
  const hot = moved > 0.005
  const title = hot ? `${Math.round(moved * 100)}% of keys moved` : scheme === 'mod' ? `hash mod ${nodes}` : scheme === 'ring' ? `hash ring · ${nodes} nodes` : `ring · ${nodes} nodes × 3 virtual`
  const NODE_COLORS = ['#0e7490', '#7c3aed', '#d97706', '#16a34a', '#db2777']
  if (scheme === 'mod') {
    // one bucket per node; a key goes to bucket (hash mod n), so changing n reshuffles almost everything
    const bw = 22, gap = 6, x0 = cx - (nodes * bw + (nodes - 1) * gap) / 2
    for (let k = 0; k < nodes; k++) {
      roundRect(ctx, x0 + k * (bw + gap), cy - 12, bw, 24, 5, hot ? '#fee2e2' : '#ecfeff', hot ? '#f87171' : NODE_COLORS[k % NODE_COLORS.length], 1.6)
      text(ctx, String(k), x0 + k * (bw + gap) + bw / 2, cy, '700 11px "JetBrains Mono"', hot ? '#dc2626' : NODE_COLORS[k % NODE_COLORS.length])
    }
    text(ctx, title, cx, cy - 26, '700 10.5px Inter', hot ? '#dc2626' : '#0e7490')
    return
  }
  const r = 30
  line(ctx, '#a5f3fc', 6, () => { ctx.arc(cx, cy, r, 0, Math.PI * 2) })
  if (hot) line(ctx, '#f87171', 6, () => { ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, moved) * Math.PI * 2) })
  const per = scheme === 'vnodes' ? 3 : 1, total = nodes * per
  for (let k = 0; k < total; k++) {
    const a = -Math.PI / 2 + (k / total) * Math.PI * 2 + 0.4
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, per > 1 ? 3.6 : 5, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = NODE_COLORS[k % nodes % NODE_COLORS.length]; ctx.stroke()
  }
  text(ctx, title, cx, cy - r - 14, '700 10.5px Inter', hot ? '#dc2626' : '#0e7490')
}

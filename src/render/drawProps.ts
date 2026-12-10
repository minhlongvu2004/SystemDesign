/** Small lesson props drawn on top of the parts: a breaker switch, a receipt slip, a phone, a retry pile, heartbeats, a "no backup" tag. */
import type { BreakerState, NodeSpec, ServerState, World } from '../sim/types'
import { face, line, roundRect, text } from './icons'
import type { Mood } from './mood'
import { MOODS } from './palette'
import { RETRY_COLOR } from '../sim/ops'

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
  if (s.lastDup > slip.lastDup) {
    slip.lastDup = s.lastDup
    slip.lines.push({ order: slip.order, dup: true })
  } else if (s.lastServe > slip.lastServe && w.now - slip.lastAt >= 0.3) {
    slip.lastServe = s.lastServe
    slip.lastAt = w.now
    slip.lines.push({ order: ++slip.order, dup: false })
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

const HALF_H: Record<string, [number, number]> = { balancer: [38, 38], server: [26, 34], database: [26, 34] }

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

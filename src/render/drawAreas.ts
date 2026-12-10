import { EDGE } from '../sim/layout'
import type { Area, ServerState, World } from '../sim/types'
import { line, roundRect, text } from './icons'
import { AREA } from './palette'

interface Box { x0: number; y0: number; x1: number; y1: number }

/** A server card is wider for a big server and for a long label. */
export function serverCardWidth(ctx: CanvasRenderingContext2D, s: ServerState, label: string): number {
  ctx.font = '600 12.5px Inter'
  return Math.max(s.capacity >= 2000 ? 150 : 132, Math.ceil(ctx.measureText(label).width) + 66)
}

/** Where a part's card sits on the canvas. */
function cardBox(ctx: CanvasRenderingContext2D, w: World, id: string): Box | null {
  const p = w.pos[id], spec = w.specs[id]
  if (!p || !spec) return null
  const k = spec.kind
  if (k === 'server' || k === 'database') {
    const x0 = p.x - EDGE.server
    return { x0, y0: p.y - 26, x1: x0 + serverCardWidth(ctx, w.nodes[id] as ServerState, spec.label), y1: p.y + 34 }
  }
  const half = { shoppers: 54, balancer: 48, cache: 46, bots: 54, limiter: 52, queue: 56 }[k]
  const [up, down] = k === 'shoppers' ? [52, 92] : k === 'bots' || k === 'queue' ? [44, 44] : [38, 58]
  return { x0: p.x - half, y0: p.y - up, x1: p.x + half, y1: p.y + down }
}

const PAD = 12, LABEL_ROOM = 24

function areaBoxes(ctx: CanvasRenderingContext2D, w: World, areas: Area[]): Map<string, Box> {
  const byId = new Map(areas.map(a => [a.id, a]))
  const out = new Map<string, Box>()
  const resolve = (a: Area, depth = 0): Box | null => {
    if (out.has(a.id)) return out.get(a.id)!
    if (a.rect) {
      const b = { x0: a.rect.x, y0: a.rect.y, x1: a.rect.x + a.rect.w, y1: a.rect.y + a.rect.h }
      out.set(a.id, b)
      return b
    }
    const parts = (a.around ?? []).map(id => {
      const inner = byId.get(id)
      return inner && depth < 4 ? resolve(inner, depth + 1) : cardBox(ctx, w, id)
    }).filter((b): b is Box => b != null)
    if (!parts.length) return null
    const b = {
      x0: Math.min(...parts.map(p => p.x0)) - PAD,
      y0: Math.min(...parts.map(p => p.y0)) - LABEL_ROOM,
      x1: Math.max(...parts.map(p => p.x1)) + PAD,
      y1: Math.max(...parts.map(p => p.y1)) + PAD,
    }
    out.set(a.id, b)
    return b
  }
  for (const a of areas) resolve(a)
  return out
}

/** Zones and regions as coloured backdrops. A zone whose server is dead goes dark: a power cut. */
export function drawAreas(ctx: CanvasRenderingContext2D, w: World): void {
  const areas = w.topology.areas
  if (!areas?.length) return
  const boxes = areaBoxes(ctx, w, areas)
  for (const a of areas) {
    const b = boxes.get(a.id)
    if (!b) continue
    const dark = a.darkWhen != null && (w.nodes[a.darkWhen] as ServerState | undefined)?.alive === false
    const c = dark ? AREA.dark : AREA[a.tone]
    const outline = a.tone === 'city'
    if (outline) ctx.setLineDash([6, 5])
    else if (a.note) ctx.setLineDash([4, 4])
    roundRect(ctx, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, outline ? 18 : 14, c.fill, c.stroke, outline ? 1.4 : 1.2)
    ctx.setLineDash([])
    const label = a.label.toUpperCase() + (a.note ? ` · ${a.note}` : '') + (dark ? ' · ⚡ power cut' : '')
    text(ctx, label, b.x0 + 12, b.y0 + 12, '700 10.5px Inter', c.text, 'left')
    if (a.tone === 'overseas') ocean(ctx, b)
  }
}

/** Two wavy lines just above an overseas region: the ocean every request crosses. */
function ocean(ctx: CanvasRenderingContext2D, b: Box): void {
  for (const dy of [-26, -16]) {
    line(ctx, AREA.ocean, 1.6, () => {
      for (let x = b.x0; x <= b.x1; x += 4) {
        const y = b.y0 + dy + Math.sin((x - b.x0) / 9) * 2.5
        if (x === b.x0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
    })
  }
}

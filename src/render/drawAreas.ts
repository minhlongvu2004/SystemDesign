import { EDGE } from '../sim/layout'
import type { Area, NodeSpec, ServerState, World } from '../sim/types'
import { line, roundRect, text } from './icons'
import { AREA } from './palette'

interface Box { x0: number; y0: number; x1: number; y1: number }

/** Extra card width for each rack after the first (see NodeSpec.racks). */
export const RACK_STEP = 22

/** A server card is wider for a big server, for a long label, and for each extra rack. */
export function serverCardWidth(ctx: CanvasRenderingContext2D, s: ServerState, spec: NodeSpec): number {
  ctx.font = '600 12.5px Inter'
  return Math.max(s.capacity >= 2000 ? 150 : 132, Math.ceil(ctx.measureText(spec.label).width) + 66) + ((spec.racks ?? 1) - 1) * RACK_STEP
}

/** Where a part's card sits on the canvas. */
function cardBox(ctx: CanvasRenderingContext2D, w: World, id: string): Box | null {
  const p = w.pos[id], spec = w.specs[id]
  if (!p || !spec) return null
  const k = spec.kind
  if (k === 'server' || k === 'database') {
    const x0 = p.x - EDGE.server
    return { x0, y0: p.y - 26, x1: x0 + serverCardWidth(ctx, w.nodes[id] as ServerState, spec), y1: p.y + 34 }
  }
  const half = { shoppers: 54, balancer: 48, cache: 46, bots: 54, limiter: 52, queue: 56 }[k]
  const [up, down] = k === 'shoppers' ? [52, 92] : k === 'bots' || k === 'queue' ? [44, 44] : [38, 58]
  return { x0: p.x - half, y0: p.y - up, x1: p.x + half, y1: p.y + down }
}

const PAD = 12, LABEL_ROOM = 24, TIGHT_X = 24, TIGHT_Y = 5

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
    const [left, top, right, bottom] = a.tight ? [TIGHT_X, TIGHT_Y, 8, TIGHT_Y - 2] : [PAD, LABEL_ROOM, PAD, PAD]
    const b = {
      x0: Math.min(...parts.map(p => p.x0)) - left,
      y0: Math.min(...parts.map(p => p.y0)) - top,
      x1: Math.max(...parts.map(p => p.x1)) + right,
      y1: Math.max(...parts.map(p => p.y1)) + bottom,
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
    const dark = a.darkWhen != null && [a.darkWhen].flat().every(id => (w.nodes[id] as ServerState | undefined)?.alive === false)
    const c = dark ? AREA.dark : AREA[a.tone]
    const outline = a.tone === 'city'
    if (outline) ctx.setLineDash([6, 5])
    else if (a.note) ctx.setLineDash([4, 4])
    roundRect(ctx, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, outline ? 18 : 14, c.fill, c.stroke, outline ? 1.4 : 1.2)
    ctx.setLineDash([])
    const label = a.label.toUpperCase() + (a.note ? ` · ${a.note}` : '') + (dark ? ` · ⚡ ${a.darkLabel ?? 'power cut'}` : '')
    if (a.tight) {
      // written up the left side, so a tall column of parts can sit close together
      ctx.save()
      ctx.translate(b.x0 + 11, (b.y0 + b.y1) / 2)
      ctx.rotate(-Math.PI / 2)
      text(ctx, label, 0, 0, '700 10px Inter', c.text)
      ctx.restore()
    } else text(ctx, label, b.x0 + 12, b.y0 + 12, '700 10.5px Inter', c.text, 'left')
    if (a.ocean) ocean(ctx, b, a.ocean)
  }
}

/** Two wavy lines beside an overseas region: the ocean every request crosses. */
function ocean(ctx: CanvasRenderingContext2D, b: Box, side: 'above' | 'left'): void {
  for (const d of [-26, -16]) {
    line(ctx, AREA.ocean, 1.6, () => {
      const [from, to] = side === 'above' ? [b.x0, b.x1] : [b.y0, b.y1]
      for (let v = from; v <= to; v += 4) {
        const wave = Math.sin((v - from) / 9) * 2.5
        const [x, y] = side === 'above' ? [v, b.y0 + d + wave] : [b.x0 + d + wave, v]
        if (v === from) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
    })
  }
}

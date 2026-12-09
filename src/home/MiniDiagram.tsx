import { layout } from '../sim/layout'
import type { BlockKind, NodeSpec, Topology } from '../sim/types'
import { BALANCER, BOT, CACHE, LIMITER, MOODS, QUEUE_CARD, SERVER_STATE } from '../render/palette'

const LOOK: Record<BlockKind, { fill: string; stroke: string; text: string }> = {
  shoppers: { fill: MOODS[0].fill, stroke: MOODS[0].stroke, text: MOODS[0].text },
  server: SERVER_STATE.healthy,
  database: SERVER_STATE.healthy,
  balancer: BALANCER,
  cache: CACHE,
  bots: BOT,
  limiter: LIMITER,
  queue: QUEUE_CARD,
}
const FONT = 30
const BOX_H = 84
const COL_GAP = 44

/** Labels longer than 10 letters go on two lines, so boxes stay narrow and the text stays readable when the drawing is small. */
function lines(label: string): string[] {
  const words = label.split(' ')
  if (words.length < 2 || label.length <= 10) return [label]
  let best = [label], width = Infinity
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ')
    if (Math.max(a.length, b.length) < width) { width = Math.max(a.length, b.length); best = [a, b] }
  }
  return best
}
const boxW = (n: NodeSpec) => Math.max(100, Math.max(...lines(n.label).map(t => t.length)) * FONT * 0.58 + 30)

/** A small still drawing of a lesson's starting setup, in the simulator's colours. It shows where you start, never the answer. */
export function MiniDiagram({ topology, title }: { topology: Topology; title: string }) {
  const nodes = topology.nodes
  // keep the simulator's rows, but pack the columns by their widest box so labels can be larger than on the canvas
  const pos = layout(topology)
  const cols = [...new Set(nodes.map(n => n.col))].sort((a, b) => a - b)
  let x = 0
  const colX = new Map<number, number>()
  for (const c of cols) {
    const w = Math.max(...nodes.filter(n => n.col === c).map(boxW))
    colX.set(c, x + w / 2)
    x += w + COL_GAP
  }
  for (const n of nodes) pos[n.id] = { x: colX.get(n.col)!, y: pos[n.id].y }
  const xs = nodes.flatMap(n => [pos[n.id].x - boxW(n) / 2, pos[n.id].x + boxW(n) / 2])
  const ys = nodes.flatMap(n => [pos[n.id].y - BOX_H / 2, pos[n.id].y + BOX_H / 2])
  const pad = 14
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad
  const byId = new Map(nodes.map(n => [n.id, n]))
  const link = (a: NodeSpec, b: NodeSpec, dashed: boolean) => {
    const ax = pos[a.id].x + boxW(a) / 2, ay = pos[a.id].y, bx = pos[b.id].x - boxW(b) / 2, by = pos[b.id].y
    const mx = (ax + bx) / 2
    return <path key={`${a.id}-${b.id}-${dashed}`} d={`M${ax} ${ay} C${mx} ${ay} ${mx} ${by} ${bx} ${by}`} fill="none" stroke="#9db4d3" strokeWidth={4} strokeDasharray={dashed ? '8 8' : undefined} strokeLinecap="round" />
  }
  return (
    <svg className="mini-diagram" viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} role="img" aria-label={`Where you start in ${title}: ${nodes.map(n => n.label).join(', ')}`}>
      {nodes.flatMap(n => [
        ...(n.to ?? []).map(id => byId.get(id)).filter((b): b is NodeSpec => !!b).map(b => link(n, b, false)),
        ...(n.writeTo && byId.get(n.writeTo) ? [link(n, byId.get(n.writeTo)!, true)] : []),
      ])}
      {nodes.map(n => {
        const { x, y } = pos[n.id], w = boxW(n), c = LOOK[n.kind]
        return (
          <g key={n.id}>
            <rect x={x - w / 2} y={y - BOX_H / 2} width={w} height={BOX_H} rx={14} fill={c.fill} stroke={c.stroke} strokeWidth={2.5} />
            {(n.kind === 'server' || n.kind === 'database') && <circle cx={x - w / 2 + 16} cy={y} r={6} fill={n.color ?? '#3b82f6'} />}
            <text x={x + ((n.kind === 'server' || n.kind === 'database') ? 8 : 0)} y={y + FONT * 0.36 - (lines(n.label).length - 1) * FONT * 0.55} textAnchor="middle" fontSize={FONT} fontWeight={600} fill={c.text} fontFamily="Inter, sans-serif">
              {lines(n.label).map((t, k) => <tspan key={k} x={x + ((n.kind === 'server' || n.kind === 'database') ? 8 : 0)} dy={k ? FONT * 1.1 : 0}>{t}</tspan>)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { fmtAlt, pinName, timeText, type Waypoint } from '../trail/model'

interface Props {
  waypoints: Waypoint[]
  selected?: string
  /** `how` is 'key' when arrow keys moved the selection */
  onSelect(id: string, how?: 'click' | 'key'): void
}

type Pt = { x: number; y: number }
interface Geometry { W: number; H: number; pts: Pt[]; labelRight(i: number): boolean; maxChars: number }

/** Wide: the path swings across the card. Compact (narrow columns): it wiggles down the left so labels keep 15px text. */
function geometry(n: number, compact: boolean): Geometry {
  if (compact) {
    const gap = 84
    return { W: 360, H: 44 + n * gap, pts: Array.from({ length: n }, (_, k) => ({ x: 46 + Math.sin(k * 1.25 + 0.5) * 16, y: 56 + k * gap })), labelRight: () => true, maxChars: 28 }
  }
  const gap = 92
  const pts = Array.from({ length: n }, (_, k) => ({ x: 350 + Math.sin(k * 1.25 + 0.5) * 215, y: 52 + k * gap }))
  return { W: 700, H: 44 + n * gap, pts, labelRight: i => pts[i].x < 350, maxChars: 40 }
}

const seg = (p: Pt, q: Pt) => { const c = (q.y - p.y) / 2; return ` C${p.x} ${p.y + c} ${q.x} ${q.y - c} ${q.x} ${q.y}` }
const pathOf = (pts: Pt[]) => pts.reduce((d, q, i) => (i ? d + seg(pts[i - 1], q) : `M${q.x} ${q.y}`), '')
const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t)
const pinShape = ({ x, y }: Pt) =>
  `M${x} ${y + 20} C${x - 9} ${y + 8} ${x - 15} ${y + 1} ${x - 15} ${y - 6} A15 15 0 1 1 ${x + 15} ${y - 6} C${x + 15} ${y + 1} ${x + 9} ${y + 8} ${x} ${y + 20}Z`

function useCompact(ref: RefObject<HTMLDivElement | null>): boolean {
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setCompact(e.contentRect.width < 560))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return compact
}

export function TrailMap({ waypoints, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const compact = useCompact(box)
  const pinRefs = useRef(new Map<string, SVGGElement>())
  const focusNext = useRef<string | null>(null)
  const g = geometry(waypoints.length, compact)

  useEffect(() => {
    if (focusNext.current && focusNext.current === selected) pinRefs.current.get(selected)?.focus()
    focusNext.current = null
  }, [selected])

  const lead = waypoints.findIndex(w => w.state !== 'done')
  const solidTo = lead < 0 ? waypoints.length : lead + 1

  const onKey = (e: KeyboardEvent, i: number) => {
    let to = -1
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') to = Math.min(waypoints.length - 1, i + 1)
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') to = Math.max(0, i - 1)
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = waypoints.length - 1
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelect(waypoints[i].lesson.id)
      return
    } else return
    e.preventDefault()
    const id = waypoints[to].lesson.id
    focusNext.current = id
    if (id === selected) pinRefs.current.get(id)?.focus()
    else onSelect(id, 'key')
  }

  return (
    <div className="trail" ref={box}>
      <svg viewBox={`0 0 ${g.W} ${g.H}`} role="group" aria-label="Trail of waypoints">
        <path d={pathOf(g.pts)} className="path-dash" />
        {solidTo > 1 && <path d={pathOf(g.pts.slice(0, solidTo))} className="path-done" />}
        {waypoints.map((w, i) => {
          const p = g.pts[i], sel = w.lesson.id === selected, right = g.labelRight(i)
          const off = sel ? 40 : 28, tx = right ? p.x + off : p.x - off
          const last = i === waypoints.length - 1
          const status = w.state === 'done' ? (w.best != null ? `✓ ${w.best}% · ` : '✓ Done · ') : w.state === 'current' ? 'You are here · ' : w.state === 'locked' ? 'Locked · ' : ''
          return (
            <g
              key={w.lesson.id}
              ref={el => { if (el) pinRefs.current.set(w.lesson.id, el); else pinRefs.current.delete(w.lesson.id) }}
              className={`pin ${w.state} ${sel ? 'sel' : ''}`}
              role="button"
              tabIndex={sel || (!selected && i === 0) ? 0 : -1}
              aria-label={pinName(w)}
              aria-pressed={sel}
              onClick={() => onSelect(w.lesson.id)}
              onKeyDown={e => onKey(e, i)}
            >
              <title>{w.lesson.title}</title>
              {last && (
                <g className="flag" aria-hidden="true">
                  <path d={`M${p.x + 14} ${p.y - 18}v-34`} stroke="#5d5444" strokeWidth={2} />
                  <path d={`M${p.x + 14} ${p.y - 52}l22 7-22 7z`} fill="var(--flag)" />
                </g>
              )}
              <circle className="hit" cx={p.x} cy={p.y - 2} r={30} />
              {w.state === 'current' && <circle className="pulse" cx={p.x} cy={p.y - 6} r={16} />}
              {sel && <circle className="ring" cx={p.x} cy={p.y - 6} r={25} />}
              <circle className="kbd" cx={p.x} cy={p.y - 6} r={31} />
              <path className="pin-body" d={pinShape(p)} />
              <text className="pin-n" x={p.x} y={p.y - 2} textAnchor="middle">{w.state === 'done' ? '✓' : w.n}</text>
              {w.state === 'done' && w.nextPart >= 0 && <circle className="todo-dot" cx={p.x + 12} cy={p.y - 18} r={5} />}
              {w.state === 'locked' && (
                <g transform={`translate(${p.x + 6} ${p.y - 26})`} className="pin-lock">
                  <rect x={0} y={5} width={11} height={8} rx={2} />
                  <path d="M2.5 5V3.5a3 3 0 0 1 6 0V5" fill="none" strokeWidth={1.6} />
                </g>
              )}
              <text className="pin-name" x={tx} y={p.y - 8} textAnchor={right ? 'start' : 'end'}>{cut(w.lesson.title, g.maxChars)}</text>
              <text className="pin-meta" x={tx} y={p.y + 10} textAnchor={right ? 'start' : 'end'}>{status}{timeText(w)} · {fmtAlt(w.alt)}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

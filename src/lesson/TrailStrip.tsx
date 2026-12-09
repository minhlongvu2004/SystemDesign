import type { CSSProperties } from 'react'
import { openHref, pinName, type Waypoint } from '../trail/model'
import { Badge, LockIcon } from '../ui/ui'
import { hue } from '../ui/hue'

interface Props {
  sectionTitle: string
  sectionIndex: number
  waypoints: Waypoint[]
  /** the lesson open now */
  active: string
}

/** The section's waypoints as small stops on a line, in the lesson page's top bar. */
export function TrailStrip({ sectionTitle, sectionIndex, waypoints, active }: Props) {
  return (
    <nav className="strip card" aria-label={`${sectionTitle} trail`} style={{ '--c': hue(sectionIndex) } as CSSProperties}>
      <Badge index={sectionIndex} />
      <b className="strip-title">{sectionTitle}</b>
      <ol className="stops">
        {waypoints.map((w, i) => {
          const here = w.lesson.id === active
          const cls = `stop ${w.state} ${here ? 'here' : ''}`
          const dot = <span className="stop-dot" aria-hidden="true">{w.state === 'done' ? '✓' : w.state === 'locked' ? <LockIcon size={10} /> : w.n}</span>
          return (
            <li key={w.lesson.id} className={i && waypoints[i - 1].state === 'done' ? 'after-done' : ''}>
              {here ? (
                <span className={cls} role="img" aria-label={pinName(w)} aria-current="step" title={w.lesson.title}>{dot}</span>
              ) : w.state === 'locked' ? (
                <span className={cls} role="img" aria-label={pinName(w)} title={w.lesson.title}>{dot}</span>
              ) : (
                <a className={cls} href={openHref(w)} aria-label={pinName(w)} title={w.lesson.title}>{dot}</a>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

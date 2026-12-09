import type { CSSProperties } from 'react'
import { mapHref, openHref, pinName, type Waypoint } from '../trail/model'
import { Badge, LockIcon } from '../ui/ui'
import { hue } from '../ui/hue'

interface Props {
  sectionTitle: string
  sectionIndex: number
  waypoints: Waypoint[]
  /** the lesson open now */
  active: string
}

/** The section's waypoints as small stops on a line, with a way back to the full map. */
export function TrailStrip({ sectionTitle, sectionIndex, waypoints, active }: Props) {
  const me = waypoints.find(w => w.lesson.id === active)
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
              {w.state === 'locked' ? (
                <span className={cls} aria-label={pinName(w)} title={w.lesson.title}>{dot}</span>
              ) : (
                <a className={cls} href={openHref(w)} aria-label={pinName(w)} aria-current={here ? 'step' : undefined} title={w.lesson.title}>
                  {dot}
                  {here && <em>{w.lesson.title}</em>}
                </a>
              )}
            </li>
          )
        })}
      </ol>
      {me && <a className="btn-ghost sm" href={mapHref(me)}>See full map</a>}
    </nav>
  )
}

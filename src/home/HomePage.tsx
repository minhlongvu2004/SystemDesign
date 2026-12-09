import { useRef, useState } from 'react'
import type { Lesson } from '../lessons/types'
import type { Section } from '../lessons'
import { currentLesson, type Progress } from '../progress/store'
import { MenuButton } from '../app/AppShell'
import { defaultSelection, fmtAlt, openHref, sectionDone, sectionWaypoints } from '../trail/model'
import { Badge, StatPill } from '../ui/ui'
import { TrailMap } from './TrailMap'
import { Briefing } from './Briefing'

interface Props {
  lessons: Lesson[]
  sections: Section[]
  progress: Progress
  /** the section whose map is shown */
  sectionId: string
  /** the selected waypoint, from the address; otherwise the current lesson or the first one not done */
  selected?: string
  note?: string
  onSelect(id: string): void
}

export function HomePage({ lessons, sections, progress, sectionId, selected, note, onSelect }: Props) {
  const [noteShown, setNoteShown] = useState(true)
  const briefRef = useRef<HTMLDivElement>(null)
  const index = Math.max(0, sections.findIndex(s => s.id === sectionId))
  const section = sections[index]
  const wps = sectionWaypoints(section.id, lessons, progress)
  const selId = selected && wps.some(w => w.lesson.id === selected) ? selected : defaultSelection(wps)
  const si = Math.max(0, wps.findIndex(w => w.lesson.id === selId))
  const w = wps[si]
  const cur = currentLesson(lessons, progress)
  const curW = cur && sectionWaypoints(cur.section, lessons, progress).find(x => x.lesson.id === cur.id)
  const left = wps.reduce((a, x) => a + x.left, 0)

  const select = (id: string, how?: 'click' | 'key') => {
    onSelect(id)
    if (how !== 'key' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 900px)').matches) {
      briefRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <>
      <div className="topbar">
        <MenuButton />
        <span className="crumb"><span>Map</span> / <b>{section.title}</b></span>
      </div>
      <div className="home">
        {note && noteShown && (
          <div className="route-note" role="status">
            <span>{note}</span>
            <button className="link-btn" onClick={() => setNoteShown(false)}>Dismiss</button>
          </div>
        )}
        <div className="map card">
          <header className="map-head">
            <Badge index={index} />
            <h1>{section.title}</h1>
            <span className="grow" />
            <div className="stats">
              <StatPill>{sectionDone(wps)}/{wps.length} waypoints</StatPill>
              <StatPill>⏱ ~{left} min to summit</StatPill>
              <StatPill>{fmtAlt(wps[wps.length - 1]?.alt ?? 0)}</StatPill>
            </div>
            {curW && (
              <a className="btn-primary sm" href={openHref(curW)}>{curW.partsDone ? 'Resume' : 'Start'} {curW.lesson.title} →</a>
            )}
          </header>
          <div className="mapgrid">
            <TrailMap waypoints={wps} selected={w?.lesson.id} onSelect={select} />
            <div className="brief-col" ref={briefRef}>
              {w && (
                <Briefing
                  w={w}
                  next={wps[si + 1]}
                  sectionTitle={section.title}
                  unlockAfter={w.state === 'locked' ? cur?.title : undefined}
                  onSelect={id => select(id)}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

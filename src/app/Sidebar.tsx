import type { CSSProperties } from 'react'
import type { Lesson } from '../lessons/types'
import type { Section } from '../lessons'
import type { Progress } from '../progress/store'
import { notesHash } from './route'
import { mapHref, openHref, sectionDone, sectionWaypoints, stateText } from '../trail/model'
import { Badge, LockIcon, ProgressBar } from '../ui/ui'
import { hue } from '../ui/hue'

interface Props {
  sections: Section[]
  lessons: Lesson[]
  progress: Progress
  /** the section whose lessons are listed, or null when all are folded */
  openSection: string | null
  /** the lesson page being shown, if any */
  activeLesson?: string
  /** the section whose notes page is being shown, if any */
  activeNotes?: string
  onSectionClick(id: string): void
}

export function Sidebar({ sections, lessons, progress, openSection, activeLesson, activeNotes, onSectionClick }: Props) {
  const done = lessons.filter(l => progress.lessons[l.id]?.accepted).length
  return (
    <>
      <a className="brand" href="#/">
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="var(--accent)" />
          <path d="M5 17l5-7 3 4 2-3 4 6z" fill="#fffdf6" />
        </svg>
        Sysdesign
      </a>
      <div className="overall">
        <div><b>{done} of {lessons.length}</b> lessons done</div>
        <ProgressBar value={lessons.length ? done / lessons.length : 0} label="Course progress" />
      </div>
      <nav className="outline" aria-label="Sections">
        {sections.map((s, i) => {
          const wps = sectionWaypoints(s.id, lessons, progress)
          if (!wps.length) return null
          const open = openSection === s.id
          const d = sectionDone(wps)
          return (
            <div key={s.id} className={`sec ${open ? 'open' : ''}`} style={{ '--c': hue(i) } as CSSProperties}>
              <button className="sec-row" aria-expanded={open} aria-controls={`sec-${s.id}`} onClick={() => onSectionClick(s.id)}>
                <Badge index={i} />
                <span className="t">{s.title}</span>
                <ProgressBar value={d / wps.length} color={hue(i)} className="mini" />
                <span className="n" aria-label={`${d} of ${wps.length} done`}>{d}/{wps.length}</span>
                <span className="chev" aria-hidden="true">›</span>
              </button>
              {open && (
                <ul className="les-list" id={`sec-${s.id}`}>
                  {wps.map(w => (
                    <li key={w.lesson.id}>
                      {activeLesson === w.lesson.id ? (
                        // the lesson open now: not a link, since following it would change nothing
                        <span className={`les ${w.state} active`} aria-current="page" title={w.lesson.title}>
                          <span className="dot" aria-hidden="true" />
                          <span className="nm">{w.lesson.title}</span>
                        </span>
                      ) : (
                        <a
                          className={`les ${w.state}`}
                          href={w.state === 'locked' ? mapHref(w) : openHref(w)}
                          aria-label={`${w.lesson.title}, ${stateText(w)}`}
                          title={w.lesson.title}
                        >
                          {w.state === 'locked' ? <LockIcon /> : <span className="dot" aria-hidden="true" />}
                          <span className="nm">{w.lesson.title}</span>
                        </a>
                      )}
                    </li>
                  ))}
                  <li>
                    {activeNotes === s.id ? (
                      <span className="les notes-link active" aria-current="page"><span aria-hidden="true">📝</span><span className="nm">Notes</span></span>
                    ) : (
                      <a className="les notes-link" href={notesHash(s.id)}><span aria-hidden="true">📝</span><span className="nm">Notes</span></a>
                    )}
                  </li>
                </ul>
              )}
            </div>
          )
        })}
      </nav>
    </>
  )
}

import { useState } from 'react'
import type { Lesson } from '../lessons/types'
import type { Section } from '../lessons'
import { lessonStatus, type Progress } from '../progress/store'
import { lessonHash } from '../app/route'

interface Props {
  lessons: Lesson[]
  sections: Section[]
  progress: Progress
  note?: string
}

const STATUS = { start: 'Start →', continue: 'Continue →', complete: '✓ Complete', locked: '🔒 Locked' }
const num = (n: number) => String(n).padStart(2, '0')

export function HomePage({ lessons, sections, progress, note }: Props) {
  const [showNote, setShowNote] = useState(true)
  return (
    <>
      <header>
        <div className="kicker">SYSTEM DESIGN // LEARN BY DOING</div>
        <h1>Build systems that don’t fall over.</h1>
        <p className="home-intro">
          Each lesson shows how requests really flow, then hands you a budget and lets you build a fix. Hidden test traffic decides if it holds.
        </p>
      </header>
      {note && showNote && (
        <div className="call hint row between" role="status">
          <span>{note}</span>
          <button className="link" onClick={() => setShowNote(false)}>Dismiss</button>
        </div>
      )}
      {sections.map(sec => {
        const live = lessons.filter(l => l.section === sec.id).map(l => ({ order: l.order, lesson: l }))
        const planned = sec.planned.filter(p => !live.some(l => l.order === p.order)).map(p => ({ order: p.order, planned: p }))
        const items = [...live, ...planned].sort((a, b) => a.order - b.order)
        return (
          <section key={sec.id} aria-labelledby={`sec-${sec.id}`} style={{ marginTop: 28 }}>
            <h2 className="section-title" id={`sec-${sec.id}`}>{sec.title}</h2>
            <div className="cards">
              {items.map(it => {
                if ('planned' in it && it.planned) {
                  return (
                    <div key={it.order} className="card soon">
                      <span className="status">Lesson {num(it.order)}</span>
                      <h3>{it.planned.title}</h3>
                      <p>Coming soon</p>
                    </div>
                  )
                }
                const l = (it as { lesson: Lesson }).lesson
                const status = lessonStatus(l.id, lessons, progress)
                const body = (
                  <>
                    <span className="status">Lesson {num(l.order)} · {STATUS[status]}</span>
                    <h3>{l.title}</h3>
                    <p>{l.lede}</p>
                  </>
                )
                return status === 'locked' ? (
                  <div key={l.id} className="card locked" aria-label={`${l.title}, locked`}>{body}</div>
                ) : (
                  <a key={l.id} className="card" href={lessonHash(l.id, 0)}>{body}</a>
                )
              })}
            </div>
          </section>
        )
      })}
    </>
  )
}

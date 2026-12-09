import { lessonHash } from '../app/route'
import { DIFFICULTY, PART_DESC, PART_SHORT, actionLabel, openHref, timeText, type Waypoint } from '../trail/model'
import { MiniDiagram } from './MiniDiagram'

interface Props {
  w: Waypoint
  next?: Waypoint
  sectionTitle: string
  /** for a locked waypoint: the lesson to finish first */
  unlockAfter?: string
  onSelect(id: string): void
}

export function Briefing({ w, next, sectionTitle, unlockAfter, onSelect }: Props) {
  const locked = w.state === 'locked'
  const l = w.lesson
  return (
    <section className="briefing card" aria-labelledby="briefing-title">
      <p className="sr-only" role="status">Briefing: {l.title}, waypoint {w.n}{locked ? ', locked' : ''}</p>
      <div className="kicker">Briefing · Waypoint {w.n} · {DIFFICULTY[l.difficulty]}</div>
      <h2 id="briefing-title">{l.title}</h2>
      <div className="job"><b>The job</b> {l.brief.job}</div>
      <figure className="diagram">
        <MiniDiagram topology={l.problem.topology} title={l.title} />
        <figcaption>Where you start</figcaption>
      </figure>
      <p className="lede">{l.lede}</p>
      <ol className="parts" aria-label="The six parts">
        {PART_SHORT.map((name, i) => {
          const done = w.parts[i]
          const now = !locked && i === w.nextPart
          const body = (
            <>
              <i aria-hidden="true">{done ? '✓' : i + 1}</i>
              <b>{name}</b>
              <span>{PART_DESC[i]}</span>
              {!locked && <em aria-hidden="true">›</em>}
            </>
          )
          return (
            <li key={name} className={`${done ? 'on' : ''} ${now ? 'now' : ''}`}>
              {locked ? <div className="part-row">{body}</div> : (
                <a className="part-row" href={lessonHash(l.id, i)} aria-label={`${name}: ${PART_DESC[i]}${done ? ', done' : now ? ', next' : ''}`}>{body}</a>
              )}
            </li>
          )
        })}
      </ol>
      <div className="act">
        {locked ? (
          <button className="btn-primary" disabled>Finish {unlockAfter ?? 'the lessons before it'} to unlock</button>
        ) : (
          <a className="btn-primary" href={openHref(w)}>{actionLabel(w)} →</a>
        )}
        <span className="meta">
          <span>⏱ {timeText(w)}</span>
          {w.best != null && <span className="good">Best {w.best}%</span>}
        </span>
      </div>
      <div className="next-on">
        {next ? (
          <>Next on the trail: <button className="link-btn" onClick={() => onSelect(next.lesson.id)}>{next.lesson.title} →</button></>
        ) : (
          <>🚩 Summit: finishing this completes {sectionTitle}.</>
        )}
      </div>
    </section>
  )
}

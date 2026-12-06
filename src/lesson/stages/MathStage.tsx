import { useEffect, useState } from 'react'
import { sameDesign } from '../../lessons/designs'
import { parseAnswer } from '../../lessons/parseAnswer'
import type { WorksheetRow } from '../../lessons/types'
import type { StageProps } from './types'

export function MathStage({ lesson, state, dispatch, sim, next }: StageProps) {
  const m = lesson.math
  const done = m.rows.every(r => state.ws[r.id]?.ok)
  const same = sameDesign(state.design, m.plan, Object.keys(m.plan))
  const { show } = sim

  useEffect(() => {
    show(lesson.build.topology(state.design), { traffic: 0 })
  }, [show, lesson.build, state.design])

  return (
    <>
      <h2>5 · The math behind it</h2>
      <p>{m.intro}</p>
      <div className="call task">{m.scenario}</div>
      <p className="muted">Press Enter or click away to check each answer.</p>
      <div className="ws">
        {m.rows.map(r => <Row key={r.id} row={r} saved={state.ws[r.id]} dispatch={dispatch} />)}
      </div>
      {done && (
        <>
          <div className="call ok" role="status">
            ✅ <b>The math says: {m.planText}</b>
            <br />
            {same ? 'That’s exactly what you built. Your instinct and the math agree.' : 'Compare that with what you built. Try it in Build and see!'}
            <br /><br />
            Next time you can <b>start</b> with this, and skip the guesswork.
          </div>
          <button className="btn primary" onClick={next}>Quick check →</button>
        </>
      )}
    </>
  )
}

function Row({ row, saved, dispatch }: { row: WorksheetRow; saved?: { raw: string; ok: boolean }; dispatch: StageProps['dispatch'] }) {
  const [raw, setRaw] = useState(saved?.raw ?? '')
  const [notNumber, setNotNumber] = useState(false)
  const v = saved ? parseAnswer(saved.raw) : null
  const check = () => {
    if (!raw.trim()) { setNotNumber(false); dispatch({ type: 'wsClear', id: row.id }); return }
    const n = parseAnswer(raw)
    if (n == null) { setNotNumber(true); dispatch({ type: 'wsClear', id: row.id }); return }
    setNotNumber(false)
    dispatch({ type: 'wsAnswer', id: row.id, raw, ok: row.accept(n) })
  }
  const cls = saved ? (saved.ok ? 'ok' : 'bad') : ''
  return (
    <div className={`wsrow ${cls}`}>
      <div className="top">
        <label className="lb" htmlFor={`ws-${row.id}`}>
          {row.label}
          <div className="fm">{row.formula}</div>
        </label>
        <input
          id={`ws-${row.id}`} inputMode="decimal" placeholder={row.unit} value={raw}
          onChange={e => setRaw(e.target.value)} onBlur={check}
          onKeyDown={e => { if (e.key === 'Enter') check() }}
        />
        <span className="st" aria-label={saved ? `${row.label}: ${saved.ok ? 'correct' : 'wrong'}` : undefined}>{saved ? (saved.ok ? '✓' : '✗') : ''}</span>
      </div>
      {notNumber && <div className="fb">Enter a number</div>}
      {saved && !saved.ok && v != null && (
        <div className="fb">
          ✗ {row.hint(v)}{' '}
          <button className="link" onClick={() => { setRaw(String(row.answer)); dispatch({ type: 'wsReveal', id: row.id, raw: String(row.answer) }) }}>show answer</button>
        </div>
      )}
      {saved?.ok && row.note && <div className="note">{row.note}</div>}
    </div>
  )
}

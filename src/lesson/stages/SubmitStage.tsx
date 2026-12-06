import { useEffect, useRef } from 'react'
import { designCost } from '../../lessons/designs'
import { CaseList } from './CaseList'
import type { StageProps } from './types'

export function SubmitStage({ lesson, state, dispatch, sim, next, go, onAccepted }: StageProps) {
  const s = lesson.submit, b = lesson.build, d = state.design
  const live = sim.run && sim.run.opts.mode === 'submit' ? sim.run : null
  const r = live ?? state.lastSubmit
  const cost = designCost(b.parts, d)
  const { show, startRun, stopRun, skipRun } = sim
  const recorded = useRef<object | null>(null)

  const begin = () => startRun({ mode: 'submit', cases: s.cases, topology: b.topology(d), seed: s.seed, maxFailPct: s.maxFailPct, maxMs: s.maxMs })

  useEffect(() => {
    if (state.submitRequested) {
      dispatch({ type: 'submitStarted' })
      begin()
    } else if (!live) show(b.topology(d), { traffic: 0 })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- runs once when Submit opens

  useEffect(() => () => stopRun(), [stopRun])

  useEffect(() => {
    if (live?.done && recorded.current !== live) {
      recorded.current = live
      dispatch({ type: 'submitDone', run: live })
      if (live.accepted) {
        dispatch({ type: 'completePart', part: 2 })
        dispatch({ type: 'completePart', part: 3 })
        onAccepted?.(d)
      }
    }
  }, [live, dispatch, onAccepted, d])

  return (
    <>
      <h2>4 · Submit</h2>
      <p className="muted">Your design: {b.describe(d)}</p>
      {!r && <button className="btn go" disabled={b.isEmpty(d) || cost > b.budget} onClick={begin}>Submit ▶</button>}
      {r && <CaseList cases={s.cases} results={r.results} running={r.done ? null : r.index} hidden showMs={s.maxMs != null} />}
      {r && !r.done && (
        <div className="row">
          <p className="muted" role="status">Running case {r.index + 1} of {s.cases.length}: {s.cases[r.index].name}…</p>
          <button className="btn" onClick={skipRun}>Skip animation ⏭</button>
        </div>
      )}
      {r?.done && r.accepted && (
        <div className="call ok" role="status">
          <div className="verdict">✅ Accepted</div>
          All {s.cases.length} hidden cases passed, for <b>${cost}/month</b> (${b.budget - cost} under budget).
          <br /><br />
          You found it by experimenting. Next, see how an engineer would have predicted it on paper.
        </div>
      )}
      {r?.done && !r.accepted && r.failedAt != null && (
        <>
          <div className="call bad" role="status">
            <div className="verdict">❌ Failed on case {r.failedAt + 1} of {s.cases.length}</div>
            <b>{s.cases[r.failedAt].name}</b> ({s.cases[r.failedAt].desc}): {(r.results[r.failedAt].failPct * 100).toFixed(0)}% of requests dropped.
          </div>
          <div className="call hint">💡 {s.hint(d, r.failedAt, r.results[r.failedAt])}</div>
        </>
      )}
      {r?.done && (
        <div className="row">
          {r.accepted ? (
            <>
              <button className="btn primary" onClick={next}>The math behind it →</button>
              <button className="btn" onClick={() => go(2)}>← Build</button>
            </>
          ) : (
            <>
              <button className="btn primary" onClick={() => go(2)}>← Back to build</button>
              <button className="btn" onClick={begin}>↻ Submit again</button>
            </>
          )}
        </div>
      )}
    </>
  )
}

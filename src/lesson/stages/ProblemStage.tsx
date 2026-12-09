import { useEffect, useRef } from 'react'
import type { StageProps } from './types'

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

export function ProblemStage({ lesson, state, dispatch, sim, next }: StageProps) {
  const p = lesson.problem
  const { show, setTraffic } = sim
  const since = useRef<number | null>(null)

  useEffect(() => {
    show(p.topology, { traffic: state.problemTraffic, events: p.events })
  }, [show, p.topology]) // eslint-disable-line react-hooks/exhaustive-deps -- re-show only when the stage opens

  useEffect(() => {
    if (state.problemBroken) return
    if (p.breakAt.onDup && (sim.stats.dup ?? 0) > 0) { dispatch({ type: 'markBroken' }); return }
    if (sim.stats.dropPct > p.breakAt.failPct || (p.breakAt.p95Ms != null && (sim.stats.p95 ?? 0) > p.breakAt.p95Ms)) {
      if (since.current == null) since.current = sim.time
      else if (sim.time - since.current >= p.breakAt.forSeconds) dispatch({ type: 'markBroken' })
    } else since.current = null
  }, [sim.stats, sim.time, state.problemBroken, p.breakAt, dispatch])

  return (
    <>
      <h2>1 · The problem</h2>
      {p.text}
      <div className="slider">
        <label htmlFor="problem-traffic">
          Traffic <span>{fmt(state.problemTraffic)} req/s</span>
        </label>
        <input
          id="problem-traffic" type="range" min={p.slider.min} max={p.slider.max} step={p.slider.step} value={state.problemTraffic}
          aria-label="Traffic"
          onChange={e => {
            const v = Number(e.target.value)
            setTraffic(v)
            dispatch({ type: 'setProblemTraffic', value: v })
          }}
        />
      </div>
      {state.problemBroken ? (
        <>
          <div className="call bad">{p.brokenText}</div>
          <button className="btn primary" onClick={next}>See how →</button>
        </>
      ) : (
        <p className="muted">Keep going until something breaks…</p>
      )}
    </>
  )
}

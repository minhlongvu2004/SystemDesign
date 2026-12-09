import { useEffect, useMemo, useRef } from 'react'
import { designCost } from '../../lessons/designs'
import { gradeAll } from '../../sim/runner'
import type { CaseResult, TrafficCase } from '../../sim/runner'
import type { Lesson } from '../../lessons/types'
import { CaseList } from './CaseList'
import type { StageProps } from './types'

export function SubmitStage({ lesson, state, dispatch, sim, next, go, onAccepted }: StageProps) {
  const s = lesson.submit, b = lesson.build, d = state.design
  const live = sim.run && sim.run.opts.mode === 'submit' ? sim.run : null
  const r = live ?? state.lastSubmit
  const cost = designCost(b.parts, d)
  const { show, startRun, stopRun, skipRun } = sim
  const recorded = useRef<object | null>(null)

  // some lessons add a bill that only the run can show (usage), which counts against the budget too
  const extra = r?.done && s.bill ? s.bill.extra(d, r.results) : 0
  const total = cost + extra
  const passedCases = !!r?.done && r.accepted
  const accepted = passedCases && total <= b.budget
  const overBudget = passedCases && !accepted
  // what the cheapest passing design costs: one run of it, only once the learner has passed
  const bestTotal = useMemo(() => {
    if (!accepted || !s.best) return null
    const run = gradeAll({ mode: 'submit', cases: s.cases, topology: b.topology(s.best), seed: s.seed, maxFailPct: s.maxFailPct, maxMs: s.maxMs, maxLost: s.maxLost, maxP95: s.maxP95, maxDup: s.maxDup, maxWriteFailPct: s.maxWriteFailPct })
    return designCost(b.parts, s.best) + (s.bill ? s.bill.extra(s.best, run.results) : 0)
  }, [accepted]) // eslint-disable-line react-hooks/exhaustive-deps -- depends only on the lesson and on passing

  const begin = () => startRun({ mode: 'submit', cases: s.cases, topology: b.topology(d), seed: s.seed, maxFailPct: s.maxFailPct, maxMs: s.maxMs, maxLost: s.maxLost, maxP95: s.maxP95, maxDup: s.maxDup, maxWriteFailPct: s.maxWriteFailPct })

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
      const bill = s.bill ? s.bill.extra(d, live.results) : 0
      if (live.accepted && cost + bill <= b.budget) {
        dispatch({ type: 'completePart', part: 2 })
        dispatch({ type: 'completePart', part: 3 })
        onAccepted?.(d)
      }
    }
  }, [live, dispatch, onAccepted, d, s, b.budget, cost])

  return (
    <>
      <h2>4 · Submit</h2>
      <p className="muted">Your design: {b.describe(d)}</p>
      {!r && <button className="btn go" disabled={b.isEmpty(d) || cost > b.budget} onClick={begin}>Submit ▶</button>}
      {r && <CaseList cases={s.cases} results={r.results} running={r.done ? null : r.index} hidden showMs={s.maxMs != null} showP95={s.maxP95 != null} />}
      {r && !r.done && (
        <div className="row">
          <p className="muted" role="status">Running case {r.index + 1} of {s.cases.length}: {s.cases[r.index].name}…</p>
          <button className="btn" onClick={skipRun}>Skip animation ⏭</button>
        </div>
      )}
      {accepted && (
        <div className="call ok" role="status">
          <div className="verdict">✅ Accepted</div>
          All {s.cases.length} hidden cases passed, for <b>${total}/month</b>
          {s.bill ? <> (${cost} for the parts + ${extra} {s.bill.label})</> : <> (${b.budget - cost} under budget)</>}.
          {bestTotal != null && (
            <>
              <br /><br />
              {total <= bestTotal
                ? <>🏆 <b>That’s the cheapest design that passes.</b></>
                : <>💡 <b>Passing isn’t the same as best.</b> A different design passes the same cases for <b>${bestTotal}/month</b>, ${total - bestTotal} less. The math step shows how to find it on paper.</>}
            </>
          )}
          <br /><br />
          You found it by experimenting. Next, see how an engineer would have predicted it on paper.
        </div>
      )}
      {overBudget && s.bill && (
        <div className="call bad" role="status">
          <div className="verdict">❌ Passed every case, but over budget</div>
          Your parts cost ${cost}, and the {s.bill.label} came to <b>${extra}</b>: <b>${total}/month</b> against a ${b.budget} budget.
          <br />
          Look at what the autoscaler did during the rushes: how many extra servers did it switch on, and how early?
        </div>
      )}
      {r?.done && !passedCases && r.failedAt != null && (
        <>
          <div className="call bad" role="status">
            <div className="verdict">❌ Failed on case {r.failedAt + 1} of {s.cases.length}</div>
            <b>{s.cases[r.failedAt].name}</b> ({s.cases[r.failedAt].desc}): {failReason(s, s.cases[r.failedAt], r.results[r.failedAt])}.
          </div>
          <div className="call hint">💡 {s.hint(d, r.failedAt, r.results[r.failedAt])}</div>
        </>
      )}
      {r?.done && (
        <div className="row">
          {accepted ? (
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

/** Why a case failed, in the words the case was graded on. */
function failReason(s: Lesson['submit'], c: TrafficCase, x: CaseResult): string {
  const why: string[] = []
  if (x.failPct >= (c.maxFailPct ?? s.maxFailPct) || x.served === 0) why.push(`${(x.failPct * 100).toFixed(0)}% of requests dropped`)
  const maxMs = c.maxMs === null ? undefined : (c.maxMs ?? s.maxMs)
  if (maxMs != null && (x.ms == null || x.ms > maxMs)) why.push(x.ms == null ? 'nothing was answered' : `replies averaged ${Math.round(x.ms)} ms, over ${maxMs} ms`)
  if (s.maxP95 != null && (x.p95 == null || x.p95 > s.maxP95)) why.push(x.p95 == null ? 'nothing was answered' : `the slowest 5% took ${Math.round(x.p95)} ms or more, over ${s.maxP95} ms`)
  if (s.maxWriteFailPct != null && (x.writeFailPct ?? 0) >= s.maxWriteFailPct) why.push(`${((x.writeFailPct ?? 0) * 100).toFixed(0)}% of checkouts failed`)
  if (s.maxDup != null && (x.dup ?? 0) > s.maxDup) why.push(`${(x.dup ?? 0).toLocaleString('en-US')} requests were carried out twice`)
  const maxLost = c.maxLost ?? s.maxLost
  if (maxLost != null && (x.lost ?? 0) > maxLost) why.push(`${(x.lost ?? 0).toLocaleString('en-US')} requests were confirmed, then lost${maxLost ? ` (at most ${maxLost.toLocaleString('en-US')} allowed)` : ''}`)
  return why.length ? why.join(', and ') : `${(x.failPct * 100).toFixed(0)}% of requests dropped`
}

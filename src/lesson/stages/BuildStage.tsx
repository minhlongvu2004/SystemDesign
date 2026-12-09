import { useEffect, useRef } from 'react'
import { canAdd, designCost } from '../../lessons/designs'
import type { Design, PartDef } from '../../lessons/types'
import { CaseList } from './CaseList'
import type { StageProps } from './types'

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const PRACTICE_SEED = 2

export function BuildStage({ lesson, state, dispatch, sim, onDesignChange }: StageProps) {
  const b = lesson.build, d = state.design
  const cost = designCost(b.parts, d), over = cost > b.budget, empty = b.isEmpty(d)
  const examplesRun = sim.run && sim.run.opts.mode === 'examples' ? sim.run : null
  const busy = !!examplesRun && !examplesRun.done
  const { show, setTraffic, startRun, stopRun } = sim
  const recorded = useRef<object | null>(null)

  useEffect(() => {
    show(b.topology(d), { traffic: state.practice, seed: PRACTICE_SEED })
  }, [show, b, d]) // eslint-disable-line react-hooks/exhaustive-deps -- practice changes only retune traffic

  useEffect(() => () => stopRun(), [stopRun])

  useEffect(() => {
    if (examplesRun?.done && recorded.current !== examplesRun) {
      recorded.current = examplesRun
      dispatch({ type: 'examplesDone', results: examplesRun.results })
      show(b.topology(d), { traffic: state.practice, seed: PRACTICE_SEED })
    }
  }, [examplesRun, dispatch, show, b, d, state.practice])

  const setDesign = (next: Design) => {
    dispatch({ type: 'setDesign', design: next })
    onDesignChange?.(next)
  }

  return (
    <>
      <h2>3 · Build: fix your shop</h2>
      <div className="call task">{b.task}</div>
      <h3>Parts</h3>
      {b.parts.map(p => <PartRow key={p.id} part={p} design={d} busy={busy} canAddIt={canAdd(lesson, d, p.id)} onChange={setDesign} />)}
      <div>
        <div className="row between">
          <b>Budget</b>
          <span style={{ color: over ? 'var(--bad)' : 'inherit', fontWeight: 700 }}>${cost} / ${b.budget} per month</span>
        </div>
        <div className={`budget ${over ? 'over' : ''}`}><div style={{ width: `${Math.min(100, (cost / b.budget) * 100)}%` }} /></div>
        {over && <p className="muted" style={{ color: 'var(--bad)' }}>Over budget by ${cost - b.budget}. Remove something.</p>}
      </div>
      <h3>Try it (small scale)</h3>
      <div className="slider">
        <label htmlFor="practice-traffic">Test traffic <span>{fmt(state.practice)} req/s</span></label>
        <input
          id="practice-traffic" type="range" aria-label="Test traffic" min={b.practice.min} max={b.practice.max} step={b.practice.step}
          value={state.practice} disabled={busy || empty}
          onChange={e => { const v = Number(e.target.value); setTraffic(v); dispatch({ type: 'setPractice', value: v }) }}
        />
        <span className="muted">{b.practice.note}</span>
      </div>
      <button
        className="btn" disabled={busy || empty}
        onClick={() => startRun({ mode: 'examples', cases: b.examples, topology: b.topology(d), seed: PRACTICE_SEED, maxFailPct: lesson.submit.maxFailPct, maxMs: lesson.submit.maxMs, maxLost: lesson.submit.maxLost, maxP95: lesson.submit.maxP95, maxDup: lesson.submit.maxDup, maxWriteFailPct: lesson.submit.maxWriteFailPct })}
      >
        ▶ Run examples
      </button>
      {examplesRun && !examplesRun.done && <CaseList cases={b.examples} results={examplesRun.results} running={examplesRun.index} hidden={false} showMs={lesson.submit.maxMs != null} showP95={lesson.submit.maxP95 != null} />}
      {(!examplesRun || examplesRun.done) && state.exResults && (
        <>
          <CaseList cases={b.examples} results={state.exResults} running={null} hidden={false} showMs={lesson.submit.maxMs != null} showP95={lesson.submit.maxP95 != null} />
          <p className="muted">Examples are small. Real traffic is much bigger, so do the maths before you submit!</p>
        </>
      )}
      <button className="btn go" disabled={over || busy || empty} onClick={() => dispatch({ type: 'requestSubmit' })}>
        Submit: run {lesson.submit.cases.length} hidden cases ▶
      </button>
    </>
  )
}

function PartRow({ part, design, busy, canAddIt, onChange }: { part: PartDef; design: Design; busy: boolean; canAddIt: boolean; onChange(d: Design): void }) {
  if (part.type === 'choice') {
    if (part.showIf && !part.showIf(design)) return null
    return (
      <div className="row between">
        <label className="muted" htmlFor={`part-${part.id}`}>{part.label}</label>
        <select id={`part-${part.id}`} value={String(design[part.id])} disabled={busy} onChange={e => onChange({ ...design, [part.id]: e.target.value })}>
          {part.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    )
  }
  const name = part.label.toLowerCase()
  const control =
    part.type === 'count' ? (
      <>
        <button className="btn sm" aria-label={`Remove ${name}`} disabled={busy || Number(design[part.id]) <= 0} onClick={() => onChange({ ...design, [part.id]: Number(design[part.id]) - 1 })}>−</button>
        <span className="count" aria-label={`${part.label} count`}>{Number(design[part.id])}</span>
        <button className="btn sm" aria-label={`Add ${name}`} disabled={busy || !canAddIt} onClick={() => onChange({ ...design, [part.id]: Number(design[part.id]) + 1 })}>+</button>
      </>
    ) : (
      <span className="toggle" role="group" aria-label={part.label}>
        <button aria-label={`${part.label} off`} aria-pressed={design[part.id] !== true} className={design[part.id] !== true ? 'on' : ''} disabled={busy} onClick={() => onChange({ ...design, [part.id]: false })}>Off</button>
        <button aria-label={`${part.label} on`} aria-pressed={design[part.id] === true} className={design[part.id] === true ? 'on' : ''} disabled={busy} onClick={() => onChange({ ...design, [part.id]: true })}>On</button>
      </span>
    )
  return (
    <div className="part">
      <span className="ic" aria-hidden="true">{part.icon}</span>
      <div className="grow">
        <div className="nm">{part.label}</div>
        <div className="sp">{part.spec}</div>
      </div>
      {control}
    </div>
  )
}

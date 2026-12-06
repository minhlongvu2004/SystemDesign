import { useEffect } from 'react'
import type { StageProps } from './types'

export function LearnStage({ lesson, state, dispatch, sim, next }: StageProps) {
  const steps = lesson.learn
  const i = Math.min(state.learnStep, steps.length - 1)
  const step = steps[i]
  const { show } = sim
  const replay = () => show(step.topology, { traffic: step.traffic, events: step.events })

  useEffect(() => {
    show(step.topology, { traffic: step.traffic, events: step.events })
  }, [show, step])

  return (
    <>
      <div className="stepdots" aria-label={`Step ${i + 1} of ${steps.length}`}>
        {steps.map((_, k) => <span key={k} className={k <= i ? 'on' : ''} />)}
      </div>
      <h2>{step.title}</h2>
      <p>{step.text}</p>
      {step.replayLabel && <button className="btn" onClick={replay}>{step.replayLabel}</button>}
      <div className="row between">
        <button className="btn" disabled={i === 0} onClick={() => dispatch({ type: 'learnTo', step: i - 1 })}>← Back</button>
        {i < steps.length - 1 ? (
          <button className="btn primary" onClick={() => dispatch({ type: 'learnTo', step: i + 1 })}>Next →</button>
        ) : (
          <button className="btn primary" onClick={next}>Your turn →</button>
        )}
      </div>
    </>
  )
}

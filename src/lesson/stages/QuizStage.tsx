import { useEffect, useRef } from 'react'
import type { StageProps } from './types'

const score = ({ lesson, state }: StageProps) =>
  lesson.quiz.filter((q, i) => state.quiz.picked[i] != null && q.options[state.quiz.picked[i]].correct).length

/** Left column: intro and a progress list. */
export function QuizSide(p: StageProps) {
  const { lesson, state } = p
  const Q = state.quiz
  return (
    <>
      <h2>6 · Quick check</h2>
      <p>
        {lesson.quiz.length} quick questions, with <b>new numbers</b>, to make sure the idea stuck. Wrong answers explain themselves.
      </p>
      <div className="qprog">
        {lesson.quiz.map((q, i) => {
          const pick = Q.picked[i]
          const current = i === Q.i && !Q.finished
          const ok = pick != null && q.options[pick].correct
          const cls = pick == null ? (current ? 'run' : '') : ok ? 'pass' : 'fail'
          const st = pick == null ? (current ? '▶' : '○') : ok ? '✓' : '✗'
          return (
            <div key={i} className={`case ${cls}`}>
              <span className="st" aria-hidden="true">{st}</span>
              <span>Q{i + 1} · {q.tag}</span>
              <span className="sr-only">{pick == null ? 'not answered' : ok ? 'right' : 'wrong'}</span>
            </div>
          )
        })}
      </div>
    </>
  )
}

/** Right panel: one question at a time, then the score. */
export function QuizPanel(p: StageProps) {
  const { lesson, state, dispatch, onQuizScore } = p
  const Q = state.quiz, total = lesson.quiz.length
  const reported = useRef(false)
  const s = score(p)

  useEffect(() => {
    if (Q.finished && !reported.current) {
      reported.current = true
      onQuizScore?.(s)
      dispatch({ type: 'completePart', part: 5 })
    }
    if (!Q.finished) reported.current = false
  }, [Q.finished, s, onQuizScore, dispatch])

  if (Q.finished) {
    const wrong = lesson.quiz.map((q, i) => (q.options[Q.picked[i]]?.correct ? -1 : i)).filter(i => i >= 0)
    return (
      <>
        <span className="qtag">Results</span>
        <div className="qtext"><b>{s} / {total} correct</b>{s === total ? ' 🎉 Lesson complete!' : ''}</div>
        {wrong.length > 0 && <button className="btn primary" onClick={() => dispatch({ type: 'quizRetry', wrong })}>Retry the ones I missed</button>}
      </>
    )
  }

  const q = lesson.quiz[Q.i], pick = Q.picked[Q.i]
  return (
    <>
      <div className="row between">
        <span className="qtag">{q.tag}</span>
        <span className="muted">Question {Q.i + 1} of {total}</span>
      </div>
      <div className="qtext">{q.q}</div>
      {q.options.map((o, k) => {
        const cls = pick == null ? '' : o.correct ? 'right' : k === pick ? 'wrong' : 'dim'
        return (
          <div key={k}>
            <button className={`opt ${cls}`} disabled={pick != null} onClick={() => dispatch({ type: 'quizPick', index: Q.i, option: k })}>
              {o.text}
            </button>
            {pick === k && <div className={`expl ${o.correct ? 'ok' : 'bad'}`} role="status">{o.correct ? '✓ ' : '✗ '}{o.why}</div>}
          </div>
        )
      })}
      {pick != null && (
        <button className="btn primary" onClick={() => dispatch({ type: 'quizNext', total })}>
          {Q.i < total - 1 ? 'Next question →' : 'See results'}
        </button>
      )}
    </>
  )
}

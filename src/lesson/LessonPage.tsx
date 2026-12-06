import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import type { Design, Lesson } from '../lessons/types'
import { useLessonState } from './useLessonState'
import { useSimulation } from './useSimulation'
import { SimPanel } from './SimPanel'
import { ProblemStage } from './stages/ProblemStage'
import { LearnStage } from './stages/LearnStage'
import { BuildStage } from './stages/BuildStage'
import { SubmitStage } from './stages/SubmitStage'
import { MathStage } from './stages/MathStage'
import { QuizPanel, QuizSide } from './stages/QuizStage'
import type { StageProps } from './stages/types'

export const TAB_NAMES = ['The problem', 'Learn', 'Build', 'Submit', 'The math', 'Quick check']

export interface LessonPageProps {
  lesson: Lesson
  saved?: { design?: Design; parts?: boolean[]; stage?: number }
  onStageChange?(stage: number): void
  onAccepted?(design: Design): void
  onDesignChange?(design: Design): void
  onPartDone?(part: number): void
  onQuizScore?(score: number): void
}

const SIM_LABELS = [
  'Shoppers sending requests to your servers',
  'The setup for this Learn step',
  'Your design, running at practice traffic',
  'Your design under the hidden test cases',
  'Your design',
  '',
]

export function LessonPage(props: LessonPageProps) {
  const { lesson } = props
  const [state, dispatch] = useLessonState(lesson, props.saved)
  const sim = useSimulation()

  const go = useCallback((stage: number) => {
    dispatch({ type: 'go', stage })
    props.onStageChange?.(stage)
  }, [dispatch, props])

  const next = useCallback(() => {
    dispatch({ type: 'completePart', part: state.stage })
    go(Math.min(5, state.stage + 1))
  }, [dispatch, go, state.stage])

  // report parts that just became done (from "next" buttons or finishing the quiz)
  const reported = useRef(state.partsDone)
  const { onPartDone } = props
  useEffect(() => {
    state.partsDone.forEach((d, i) => { if (d && !reported.current[i]) onPartDone?.(i) })
    reported.current = state.partsDone
  }, [state.partsDone, onPartDone])

  const stageProps: StageProps = {
    lesson, state, dispatch, sim, next, go,
    onAccepted: props.onAccepted, onDesignChange: props.onDesignChange, onQuizScore: props.onQuizScore,
  }
  let side: ReactNode
  if (state.stage === 0) side = <ProblemStage {...stageProps} />
  else if (state.stage === 1) side = <LearnStage {...stageProps} />
  else if (state.stage === 2) side = <BuildStage {...stageProps} />
  else if (state.stage === 3) side = <SubmitStage {...stageProps} />
  else if (state.stage === 4) side = <MathStage {...stageProps} />
  else side = <QuizSide {...stageProps} />

  return (
    <>
      <header>
        <div className="kicker">{lesson.kicker}</div>
        <h1>{lesson.title}</h1>
        <p className="lede">{lesson.lede}</p>
      </header>
      <div className="tabs" role="tablist" aria-label="Lesson parts">
        {TAB_NAMES.map((name, i) => {
          const done = state.partsDone[i] && i !== state.stage
          return (
            <button
              key={name} role="tab" id={`tab-${i}`} aria-selected={i === state.stage} aria-controls="lesson-panel"
              className={`tab ${i === state.stage ? 'active' : ''} ${done ? 'done' : ''}`}
              onClick={() => go(i)}
            >
              <span className="n">{done ? '✓' : i + 1}</span>
              {name}
              <span className="tm">{lesson.times[i]}{done ? ' · done' : ''}</span>
            </button>
          )
        })}
      </div>
      <div className="main">
        <div className="side" id="lesson-panel" role="tabpanel" aria-labelledby={`tab-${state.stage}`}>{side}</div>
        <SimPanel sim={sim} label={SIM_LABELS[state.stage]} showChart={state.stage === 3} replacement={state.stage === 5 ? <QuizPanel {...stageProps} /> : undefined} />
      </div>
    </>
  )
}

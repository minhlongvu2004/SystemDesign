import type { Dispatch } from 'react'
import type { Design, Lesson } from '../../lessons/types'
import type { LessonAction, LessonState } from '../useLessonState'
import type { SimController } from '../useSimulation'

export interface StageProps {
  lesson: Lesson
  state: LessonState
  dispatch: Dispatch<LessonAction>
  sim: SimController
  /** mark this part done and open the next one */
  next(): void
  /** open another part without marking anything done */
  go(stage: number): void
  onAccepted?(design: Design): void
  onDesignChange?(design: Design): void
  onQuizScore?(score: number): void
}

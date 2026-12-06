import type { Dispatch } from 'react'
import type { Lesson } from '../../lessons/types'
import type { LessonAction, LessonState } from '../useLessonState'
import type { SimController } from '../useSimulation'

export interface StageProps {
  lesson: Lesson
  state: LessonState
  dispatch: Dispatch<LessonAction>
  sim: SimController
  /** mark this part done and open the next one */
  next(): void
}

import { useReducer } from 'react'
import type { CaseResult, Run } from '../sim/runner'
import type { Design, Lesson } from '../lessons/types'

export interface LessonState {
  stage: number
  learnStep: number
  design: Design
  practice: number
  problemTraffic: number
  problemBroken: boolean
  exResults: CaseResult[] | null
  lastSubmit: Run | null
  ws: Record<string, { raw: string; ok: boolean }>
  quiz: { i: number; picked: Record<number, number>; finished: boolean }
  partsDone: boolean[]
  /** Build asked Submit to start a run as soon as it opens */
  submitRequested: boolean
}

export type LessonAction =
  | { type: 'go'; stage: number }
  | { type: 'learnTo'; step: number }
  | { type: 'setDesign'; design: Design }
  | { type: 'setPractice'; value: number }
  | { type: 'setProblemTraffic'; value: number }
  | { type: 'markBroken' }
  | { type: 'examplesDone'; results: CaseResult[] }
  | { type: 'submitDone'; run: Run | null }
  | { type: 'wsAnswer'; id: string; raw: string; ok: boolean }
  | { type: 'wsClear'; id: string }
  | { type: 'wsReveal'; id: string; raw: string }
  | { type: 'quizPick'; index: number; option: number }
  | { type: 'quizNext'; total: number }
  | { type: 'quizRetry'; wrong: number[] }
  | { type: 'completePart'; part: number }
  | { type: 'requestSubmit' }
  | { type: 'submitStarted' }

export function initialLessonState(lesson: Lesson, saved?: { design?: Design; parts?: boolean[]; stage?: number }): LessonState {
  return {
    stage: saved?.stage ?? 0,
    learnStep: 0,
    design: saved?.design ?? lesson.build.start,
    practice: lesson.build.practice.start,
    problemTraffic: lesson.problem.slider.start,
    problemBroken: false,
    exResults: null,
    lastSubmit: null,
    ws: {},
    quiz: { i: 0, picked: {}, finished: false },
    partsDone: saved?.parts ?? [false, false, false, false, false, false],
    submitRequested: false,
  }
}

export function lessonReducer(s: LessonState, a: LessonAction): LessonState {
  switch (a.type) {
    case 'go': return { ...s, stage: a.stage }
    case 'learnTo': return { ...s, learnStep: a.step }
    case 'setDesign': return { ...s, design: a.design, exResults: null, lastSubmit: null }
    case 'setPractice': return { ...s, practice: a.value }
    case 'setProblemTraffic': return { ...s, problemTraffic: a.value }
    case 'markBroken': return { ...s, problemBroken: true }
    case 'examplesDone': return { ...s, exResults: a.results }
    case 'submitDone': return { ...s, lastSubmit: a.run }
    case 'wsAnswer': return { ...s, ws: { ...s.ws, [a.id]: { raw: a.raw, ok: a.ok } } }
    case 'wsClear': {
      const ws = { ...s.ws }
      delete ws[a.id]
      return { ...s, ws }
    }
    case 'wsReveal': return { ...s, ws: { ...s.ws, [a.id]: { raw: a.raw, ok: true } } }
    case 'quizPick':
      if (s.quiz.picked[a.index] != null) return s
      return { ...s, quiz: { ...s.quiz, picked: { ...s.quiz.picked, [a.index]: a.option } } }
    case 'quizNext':
      return s.quiz.i + 1 >= a.total ? { ...s, quiz: { ...s.quiz, finished: true } } : { ...s, quiz: { ...s.quiz, i: s.quiz.i + 1 } }
    case 'quizRetry': {
      const picked = { ...s.quiz.picked }
      for (const i of a.wrong) delete picked[i]
      return { ...s, quiz: { i: a.wrong[0] ?? 0, picked, finished: a.wrong.length === 0 } }
    }
    case 'requestSubmit': return { ...s, stage: 3, submitRequested: true, lastSubmit: null }
    case 'submitStarted': return { ...s, submitRequested: false }
    case 'completePart': {
      if (s.partsDone[a.part]) return s
      const partsDone = [...s.partsDone]
      partsDone[a.part] = true
      return { ...s, partsDone }
    }
  }
}

export function useLessonState(lesson: Lesson, saved?: { design?: Design; parts?: boolean[]; stage?: number }) {
  return useReducer(lessonReducer, undefined, () => initialLessonState(lesson, saved))
}

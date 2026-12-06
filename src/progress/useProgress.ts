import { useCallback, useState } from 'react'
import type { Design } from '../lessons/types'
import { loadProgress, saveProgress, type LessonProgress, type Progress } from './store'

const blank = (): LessonProgress => ({ parts: [false, false, false, false, false, false], accepted: false })

export function useProgress() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress())

  const update = useCallback((id: string, fn: (lp: LessonProgress) => LessonProgress) => {
    setProgress(p => {
      const next: Progress = { ...p, lessons: { ...p.lessons, [id]: fn(p.lessons[id] ?? blank()) } }
      saveProgress(next)
      return next
    })
  }, [])

  return {
    progress,
    accept: useCallback((id: string, design: Design) => update(id, lp => ({ ...lp, accepted: true, design })), [update]),
    saveDesign: useCallback((id: string, design: Design) => update(id, lp => ({ ...lp, design })), [update]),
    partDone: useCallback((id: string, part: number) => update(id, lp => {
      const parts = [...lp.parts]
      parts[part] = true
      return { ...lp, parts }
    }), [update]),
    quizScore: useCallback((id: string, score: number) => update(id, lp => ({ ...lp, quizBest: Math.max(lp.quizBest ?? 0, score) })), [update]),
  }
}

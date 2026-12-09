import type { Lesson } from './types'

/** Minutes per part, read once from the lesson's `times` strings ("~3 min" → 3). Every screen uses this, so the numbers agree. */
export function partMinutes(lesson: Lesson): number[] {
  return lesson.times.map(t => {
    const m = t.match(/(\d+(?:\.\d+)?)/)
    return m ? Number(m[1]) : 0
  })
}

export function totalMinutes(lesson: Lesson): number {
  return partMinutes(lesson).reduce((a, b) => a + b, 0)
}

/** Minutes for the parts not done yet. */
export function minutesLeft(lesson: Lesson, parts: readonly boolean[] | undefined): number {
  return partMinutes(lesson).reduce((a, m, i) => a + (parts?.[i] ? 0 : m), 0)
}

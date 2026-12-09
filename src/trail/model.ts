import type { Lesson } from '../lessons/types'
import type { Section } from '../lessons'
import { minutesLeft, totalMinutes } from '../lessons/time'
import { currentLesson, isUnlocked, type Progress } from '../progress/store'
import { lessonHash, mapHash } from '../app/route'

/** Short part names for the map, briefing and buttons (the lesson page's tabs keep their longer names). */
export const PART_SHORT = ['Problem', 'Learn', 'Build', 'Submit', 'Math', 'Check'] as const
export const PART_DESC = ['See what breaks', 'The idea in a few minutes', 'Design it in the simulator', 'Run it under real load', 'Check it with numbers', 'Quick quiz'] as const
export const DIFFICULTY = { 1: 'Easy', 2: 'Moderate', 3: 'Hard' } as const
/** metres climbed to reach a waypoint, by its difficulty */
const GAIN = { 1: 120, 2: 180, 3: 260 } as const
const START_ALT = 200

export type PinState = 'done' | 'current' | 'open' | 'locked'

export interface Waypoint {
  lesson: Lesson
  /** 1-based number within its section */
  n: number
  of: number
  state: PinState
  parts: boolean[]
  partsDone: number
  /** the first part not done yet, or -1 when all six are done */
  nextPart: number
  minutes: number
  left: number
  /** metres; restarts at 200 m in every section */
  alt: number
  best?: number
}

const NO_PARTS = [false, false, false, false, false, false]

export function sectionLessons(sectionId: string, lessons: Lesson[]): Lesson[] {
  return lessons.filter(l => l.section === sectionId).sort((a, b) => a.order - b.order)
}

export function sectionWaypoints(sectionId: string, lessons: Lesson[], p: Progress): Waypoint[] {
  const cur = currentLesson(lessons, p)
  const list = sectionLessons(sectionId, lessons)
  let alt = START_ALT
  return list.map((lesson, i) => {
    if (i) alt += GAIN[lesson.difficulty]
    const lp = p.lessons[lesson.id]
    const parts = lp?.parts ?? NO_PARTS
    const state: PinState = lp?.accepted ? 'done' : !isUnlocked(lesson.id, lessons, p) ? 'locked' : lesson.id === cur?.id ? 'current' : 'open'
    return {
      lesson, n: i + 1, of: list.length, state, parts,
      partsDone: parts.filter(Boolean).length,
      nextPart: parts.indexOf(false),
      minutes: totalMinutes(lesson),
      left: minutesLeft(lesson, parts),
      alt,
      best: lp?.quizBest,
    }
  })
}

/** The section the home page opens on: the one holding the current lesson, else the first. */
export function homeSection(sections: Section[], lessons: Lesson[], p: Progress): string {
  return currentLesson(lessons, p)?.section ?? sections[0]?.id ?? ''
}

/** Which waypoint a section map selects when the address names none. */
export function defaultSelection(wps: Waypoint[]): string | undefined {
  return (wps.find(w => w.state === 'current') ?? wps.find(w => w.state !== 'done') ?? wps[0])?.lesson.id
}

export function sectionDone(wps: Waypoint[]): number {
  return wps.filter(w => w.state === 'done').length
}

/** Where opening a waypoint goes: the first part not done, or the start when reviewing. */
export function openHref(w: Waypoint): string {
  return lessonHash(w.lesson.id, w.nextPart < 0 ? 0 : w.nextPart)
}

export function mapHref(w: Waypoint): string {
  return mapHash(w.lesson.section, w.lesson.id)
}

export function actionLabel(w: Waypoint): string {
  if (w.nextPart < 0) return 'Review'
  return w.partsDone ? `Continue at ${PART_SHORT[w.nextPart]}` : 'Start'
}

export function timeText(w: Waypoint): string {
  if (w.nextPart < 0) return `${w.minutes} min`
  return w.partsDone ? `${w.left} min left` : `${w.minutes} min`
}

export function stateText(w: Waypoint): string {
  if (w.state === 'done') return 'done'
  if (w.state === 'locked') return 'locked'
  if (w.partsDone) return 'in progress'
  return w.state === 'current' ? 'up next' : 'open'
}

export const fmtAlt = (m: number) => `▲ ${m.toLocaleString('en-US')} m`

/** "Waypoint 3 of 6, Load Balancing, in progress, 2 of 6 parts" */
export function pinName(w: Waypoint): string {
  return `Waypoint ${w.n} of ${w.of}, ${w.lesson.title}, ${stateText(w)}, ${w.partsDone} of 6 parts`
}

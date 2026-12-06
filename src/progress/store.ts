import type { Design, Lesson } from '../lessons/types'

export interface LessonProgress {
  parts: boolean[]
  accepted: boolean
  design?: Design
  quizBest?: number
}

export interface Progress {
  version: 1
  lessons: Record<string, LessonProgress>
}

export const STORAGE_KEY = 'sdl.progress.v1'

export function emptyProgress(): Progress {
  return { version: 1, lessons: {} }
}

function defaultStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

/** Never throws: missing, blocked or corrupt storage all mean "no progress yet". */
export function loadProgress(storage: Storage | undefined = defaultStorage()): Progress {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return emptyProgress()
    const p = JSON.parse(raw)
    if (!p || p.version !== 1 || typeof p.lessons !== 'object' || p.lessons === null) return emptyProgress()
    return p as Progress
  } catch {
    return emptyProgress()
  }
}

/** Never throws: a full or blocked store just means progress isn't kept. */
export function saveProgress(p: Progress, storage: Storage | undefined = defaultStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(p))
  } catch {
    // ignore: progress stays in memory for this visit
  }
}

export function isUnlocked(id: string, lessons: Lesson[], p: Progress): boolean {
  const me = lessons.find(l => l.id === id)
  if (!me) return false
  return lessons.filter(l => l.order < me.order).every(l => p.lessons[l.id]?.accepted)
}

export function lessonStatus(id: string, lessons: Lesson[], p: Progress): 'locked' | 'start' | 'continue' | 'complete' {
  if (!isUnlocked(id, lessons, p)) return 'locked'
  const lp = p.lessons[id]
  if (!lp) return 'start'
  if (lp.accepted && lp.parts.every(Boolean)) return 'complete'
  return lp.accepted || lp.parts.some(Boolean) || lp.design ? 'continue' : 'start'
}

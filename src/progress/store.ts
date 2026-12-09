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

/** Keep only well-formed fields of one saved lesson; anything malformed resets to "not started". */
function repairEntry(raw: unknown): LessonProgress {
  const e = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const partsOk = Array.isArray(e.parts) && e.parts.length === 6 && e.parts.every(x => typeof x === 'boolean')
  const out: LessonProgress = {
    parts: partsOk ? [...(e.parts as boolean[])] : [false, false, false, false, false, false],
    accepted: e.accepted === true,
  }
  if (e.design && typeof e.design === 'object' && !Array.isArray(e.design)) out.design = e.design as Design
  if (typeof e.quizBest === 'number' && Number.isFinite(e.quizBest)) out.quizBest = e.quizBest
  return out
}

/** Never throws: missing, blocked or corrupt storage all mean "no progress yet". */
export function loadProgress(storage: Storage | undefined = defaultStorage()): Progress {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return emptyProgress()
    const p = JSON.parse(raw)
    if (!p || p.version !== 1 || typeof p.lessons !== 'object' || p.lessons === null || Array.isArray(p.lessons)) return emptyProgress()
    const lessons: Record<string, LessonProgress> = {}
    for (const [id, raw] of Object.entries(p.lessons as Record<string, unknown>)) lessons[id] = repairEntry(raw)
    return { version: 1, lessons }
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

/** Review switch: adding ?unlockAll to the address opens every lesson (for the owner's play-throughs). */
function unlockAll(): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('unlockAll')
}

export function isUnlocked(id: string, lessons: Lesson[], p: Progress): boolean {
  const me = lessons.find(l => l.id === id)
  if (!me) return false
  if (unlockAll()) return true
  return lessons.filter(l => l.order < me.order).every(l => p.lessons[l.id]?.accepted)
}

export function lessonStatus(id: string, lessons: Lesson[], p: Progress): 'locked' | 'start' | 'continue' | 'complete' {
  if (!isUnlocked(id, lessons, p)) return 'locked'
  const lp = p.lessons[id]
  if (!lp) return 'start'
  if (lp.accepted && lp.parts.every(Boolean)) return 'complete'
  return lp.accepted || lp.parts.some(Boolean) || lp.design ? 'continue' : 'start'
}

/** The learner's place on the trail: the first unlocked lesson not yet accepted (undefined once every lesson is accepted). */
export function currentLesson(lessons: Lesson[], p: Progress): Lesson | undefined {
  return [...lessons].sort((a, b) => a.order - b.order).find(l => !p.lessons[l.id]?.accepted && isUnlocked(l.id, lessons, p))
}

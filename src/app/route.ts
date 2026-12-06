import type { Lesson } from '../lessons/types'
import { isUnlocked, type Progress } from '../progress/store'

export type Route = { page: 'home'; note?: string } | { page: 'lesson'; id: string; stage: number }

export function parseHash(hash: string, lessons: Lesson[], p: Progress): Route {
  const m = hash.match(/^#\/lesson\/([^/]+)(?:\/([^/]*))?\/?$/)
  if (!m) return { page: 'home' }
  let id: string
  try {
    id = decodeURIComponent(m[1])
  } catch {
    return { page: 'home', note: 'That lesson doesn’t exist yet.' }
  }
  if (!lessons.some(l => l.id === id)) return { page: 'home', note: 'That lesson doesn’t exist yet.' }
  if (!isUnlocked(id, lessons, p)) return { page: 'home', note: 'Finish the lessons before it to unlock this one.' }
  const n = Number(m[2])
  const stage = m[2] && Number.isInteger(n) && n >= 0 && n <= 5 ? n : 0
  return { page: 'lesson', id, stage }
}

export function lessonHash(id: string, stage: number): string {
  return `#/lesson/${encodeURIComponent(id)}/${stage}`
}

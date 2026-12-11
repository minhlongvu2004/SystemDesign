import type { Lesson } from '../lessons/types'
import { isUnlocked, type Progress } from '../progress/store'

export type Route =
  | { page: 'home'; note?: string }
  | { page: 'map'; section: string; lesson?: string }
  | { page: 'lesson'; id: string; stage: number }
  | { page: 'notes'; section: string }

const MISSING = 'That lesson doesn’t exist yet.'

function decode(s: string): string | undefined {
  try {
    return decodeURIComponent(s)
  } catch {
    return undefined
  }
}

export function parseHash(hash: string, lessons: Lesson[], p: Progress): Route {
  const map = hash.match(/^#\/map\/([^/]+)(?:\/([^/]*))?\/?$/)
  if (map) {
    const section = decode(map[1])
    if (!section || !lessons.some(l => l.section === section)) return { page: 'home', note: 'That part of the map doesn’t exist yet.' }
    const lesson = map[2] ? decode(map[2]) : undefined
    // a locked lesson may be selected: the map shows its briefing as a preview
    return lesson && lessons.some(l => l.id === lesson && l.section === section) ? { page: 'map', section, lesson } : { page: 'map', section }
  }
  const notes = hash.match(/^#\/notes\/([^/]+)\/?$/)
  if (notes) {
    const section = decode(notes[1])
    if (!section || !lessons.some(l => l.section === section)) return { page: 'home', note: 'That part of the map doesn’t exist yet.' }
    return { page: 'notes', section }
  }
  const m = hash.match(/^#\/lesson\/([^/]+)(?:\/([^/]*))?\/?$/)
  if (!m) return { page: 'home' }
  const id = decode(m[1])
  if (!id || !lessons.some(l => l.id === id)) return { page: 'home', note: MISSING }
  if (!isUnlocked(id, lessons, p)) return { page: 'home', note: 'Finish the lessons before it to unlock this one.' }
  const n = Number(m[2])
  const stage = m[2] && Number.isInteger(n) && n >= 0 && n <= 5 ? n : 0
  return { page: 'lesson', id, stage }
}

export function lessonHash(id: string, stage: number): string {
  return `#/lesson/${encodeURIComponent(id)}/${stage}`
}

export function notesHash(section: string): string {
  return `#/notes/${encodeURIComponent(section)}`
}

export function mapHash(section: string, lesson?: string): string {
  return `#/map/${encodeURIComponent(section)}${lesson ? `/${encodeURIComponent(lesson)}` : ''}`
}

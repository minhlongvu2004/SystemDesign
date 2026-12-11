/** The owner's free-text notes, one per section. Kept apart from lesson progress so neither can wipe the other. */
export const NOTES_KEY = 'sdl.notes.v1'

function load(): Record<string, string> {
  try {
    const p: unknown = JSON.parse(localStorage.getItem(NOTES_KEY) ?? '{}')
    return p && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function loadNote(section: string): string {
  const v = load()[section]
  return typeof v === 'string' ? v : ''
}

/** False if the browser refused to store it. */
export function saveNote(section: string, text: string): boolean {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify({ ...load(), [section]: text }))
    return true
  } catch {
    return false
  }
}

/** Every section that has a note, in course order. */
export function allNotes(sections: { id: string; title: string }[]): string {
  return sections.filter(s => loadNote(s.id).trim()).map(s => `## ${s.title}\n${loadNote(s.id).trim()}`).join('\n\n')
}

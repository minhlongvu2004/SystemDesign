/** Keeps this browser's notes and the database's the same. The browser copy stays as a backup for when the server can't be reached. */
import { loadNote, saveNote } from './notes'

export const TOKEN_KEY = 'sdl.notes.token'
/** what the database held for each section when this browser last agreed with it */
const SYNCED_KEY = 'sdl.notes.synced'

export type SyncResult = 'ok' | 'denied' | 'offline'

export function loadToken(): string {
  try { return localStorage.getItem(TOKEN_KEY) ?? '' } catch { return '' }
}
export function saveToken(token: string): void {
  try { localStorage.setItem(TOKEN_KEY, token) } catch { /* asked again next visit */ }
}

function synced(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SYNCED_KEY) ?? '{}') ?? {} } catch { return {} }
}
function markSynced(section: string, text: string): void {
  try { localStorage.setItem(SYNCED_KEY, JSON.stringify({ ...synced(), [section]: text })) } catch { /* compared again next time */ }
}

const headers = (token: string) => ({ authorization: `Bearer ${token}`, 'content-type': 'application/json' })

export async function pushNote(token: string, section: string, text: string): Promise<SyncResult> {
  try {
    const r = await fetch(`/api/notes/${section}`, { method: 'PUT', headers: headers(token), body: JSON.stringify({ text }), keepalive: text.length < 15_000 })
    if (r.status === 401) return 'denied'
    if (!r.ok) return 'offline'
    markSynced(section, text)
    return 'ok'
  } catch {
    return 'offline'
  }
}

export async function syncNotes(token: string, sections: string[]): Promise<SyncResult> {
  let remote: Record<string, string>
  try {
    const r = await fetch('/api/notes', { headers: headers(token) })
    if (r.status === 401) return 'denied'
    if (!r.ok) return 'offline'
    remote = (await r.json()).notes
    if (!remote) return 'offline'
  } catch {
    return 'offline'
  }
  let result: SyncResult = 'ok'
  for (const id of sections) {
    const local = loadNote(id), last = synced()[id] ?? '', theirs = remote[id] ?? ''
    if (local === theirs) markSynced(id, theirs)
    else if (local === last && id in remote) { saveNote(id, theirs); markSynced(id, theirs) } // only the database changed
    else if (theirs !== last && !local) { saveNote(id, theirs); markSynced(id, theirs) }
    else {
      // changed here; if it also changed there, keep both rather than lose either
      const text = theirs === last || !theirs ? local : `${theirs}\n\n${local}`
      saveNote(id, text)
      const pushed = await pushNote(token, id, text)
      if (pushed !== 'ok') result = pushed
    }
  }
  return result
}

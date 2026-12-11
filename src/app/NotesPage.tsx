import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type { Section } from '../lessons'
import { loadNote, saveNote, allNotes } from '../progress/notes'
import { loadToken, saveToken, pushNote, syncNotes, type SyncResult } from '../progress/sync'
import { MenuButton } from './AppShell'
import { mapHash } from './route'

const SAVE_AFTER_MS = 800
type State = SyncResult | 'none' | 'busy'

const STATUS: Record<State, string> = {
  none: 'Saved in this browser only. Enter your notes password to save to the database.',
  busy: 'Saving…',
  ok: 'Saved to the database ✓',
  denied: 'Wrong password. Your text is kept in this browser.',
  offline: 'Can’t reach the database. Your text is kept in this browser and uploads next time.',
}

export function NotesPage({ section, sections }: { section: Section; sections: Section[] }) {
  const [text, setText] = useState(() => loadNote(section.id))
  const [token, setToken] = useState(loadToken)
  const [password, setPassword] = useState('')
  const [state, setState] = useState<State>(() => (loadToken() ? 'busy' : 'none'))
  const [kept, setKept] = useState(true)
  const [copied, setCopied] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef<(() => void) | null>(null)

  const sync = useCallback(async (t: string) => {
    const result = await syncNotes(t, sections.map(s => s.id))
    setText(loadNote(section.id))
    setState(result)
  }, [section.id, sections])

  useEffect(() => {
    const t = loadToken()
    if (t) void sync(t)
    // leaving the page sends whatever is still waiting
    return () => { clearTimeout(timer.current); pending.current?.() }
  }, [sync])

  const change = (value: string) => {
    setText(value)
    setKept(saveNote(section.id, value))
    setCopied('')
    if (!token) return
    setState('busy')
    clearTimeout(timer.current)
    pending.current = () => {
      pending.current = null
      void pushNote(token, section.id, value).then(setState)
    }
    timer.current = setTimeout(() => pending.current?.(), SAVE_AFTER_MS)
  }

  const connect = (e: FormEvent) => {
    e.preventDefault()
    const t = password.trim()
    if (!t) return
    saveToken(t)
    setToken(t)
    setState('busy')
    void sync(t)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(allNotes(sections))
      setCopied('Copied ✓')
    } catch {
      setCopied('Couldn’t copy. Select the text and copy it by hand.')
    }
  }

  return (
    <>
      <div className="topbar">
        <MenuButton />
        <a className="back" href={mapHash(section.id)}>← Map</a>
        <div className="crumb"><h1>{section.title} notes</h1></div>
      </div>
      <div className="notes">
        <label htmlFor="notes-box">Your notes: what’s good, what’s bad</label>
        <textarea id="notes-box" value={text} onChange={e => change(e.target.value)} />
        <p className="notes-foot">
          <span>{kept || state === 'ok' ? STATUS[state] : 'This browser won’t save: copy your text before leaving.'}</span>
          <button className="btn" onClick={copy}>Copy all notes</button>
          <span role="status">{copied}</span>
        </p>
        {(!token || state === 'denied') && (
          <form className="notes-foot" onSubmit={connect}>
            <label htmlFor="notes-password">Notes password</label>
            <input id="notes-password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
            <button className="btn primary" type="submit">Connect</button>
          </form>
        )}
      </div>
    </>
  )
}

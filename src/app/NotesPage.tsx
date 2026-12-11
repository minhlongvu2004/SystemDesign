import { useEffect, useRef, useState } from 'react'
import type { Section } from '../lessons'
import { loadNote, saveNote, allNotes } from '../progress/notes'
import { pushNote, syncNotes, type SyncResult } from '../progress/sync'
import { MenuButton } from './AppShell'
import { mapHash } from './route'

const SAVE_AFTER_MS = 800
type State = SyncResult | 'busy'

const STATUS: Record<State, string> = {
  busy: 'Saving…',
  ok: 'Saved to the database ✓',
  offline: 'Can’t reach the database. Your text is kept in this browser and uploads next time.',
}

export function NotesPage({ section, sections }: { section: Section; sections: Section[] }) {
  const [text, setText] = useState(() => loadNote(section.id))
  const [state, setState] = useState<State>('busy')
  const [kept, setKept] = useState(true)
  const [copied, setCopied] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef<(() => void) | null>(null)

  useEffect(() => {
    void syncNotes(sections.map(s => s.id)).then(result => {
      setText(loadNote(section.id))
      setState(result)
    })
    // leaving the page sends whatever is still waiting
    return () => { clearTimeout(timer.current); pending.current?.() }
  }, [section.id, sections])

  const change = (value: string) => {
    setText(value)
    setKept(saveNote(section.id, value))
    setCopied('')
    setState('busy')
    clearTimeout(timer.current)
    pending.current = () => {
      pending.current = null
      void pushNote(section.id, value).then(setState)
    }
    timer.current = setTimeout(() => pending.current?.(), SAVE_AFTER_MS)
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
      </div>
    </>
  )
}

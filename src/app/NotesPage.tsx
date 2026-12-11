import { useState } from 'react'
import type { Section } from '../lessons'
import { loadNote, saveNote, allNotes } from '../progress/notes'
import { MenuButton } from './AppShell'
import { mapHash } from './route'

export function NotesPage({ section, sections }: { section: Section; sections: Section[] }) {
  const [text, setText] = useState(() => loadNote(section.id))
  const [saved, setSaved] = useState(true)
  const [copied, setCopied] = useState('')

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
        <textarea
          id="notes-box" value={text}
          onChange={e => {
            setText(e.target.value)
            setSaved(saveNote(section.id, e.target.value))
            setCopied('')
          }}
        />
        <p className="notes-foot">
          <span>{saved ? 'Saved in this browser only.' : 'This browser won’t save: copy your text before leaving.'}</span>
          <button className="btn" onClick={copy}>Copy all notes</button>
          <span role="status">{copied}</span>
        </p>
      </div>
    </>
  )
}

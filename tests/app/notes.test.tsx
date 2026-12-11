import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../src/app/App'
import { SECTIONS } from '../../src/lessons'
import { STORAGE_KEY } from '../../src/progress/store'
import { NOTES_KEY, allNotes, loadNote, saveNote } from '../../src/progress/notes'
import { TOKEN_KEY, syncNotes } from '../../src/progress/sync'

const sidebar = () => screen.getByRole('complementary', { name: 'Lessons' })
const box = () => screen.getByRole('textbox', { name: /notes/i })

beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '/') })
afterEach(() => { history.replaceState(null, '', '/'); vi.unstubAllGlobals() })

/** A stand-in for the server's two notes routes. */
function fakeServer(notes: Record<string, string>) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') notes[url.split('/').pop()!] = JSON.parse(String(init.body)).text
    return new Response(JSON.stringify({ notes }))
  }))
  return notes
}

describe('section notes', () => {
  it('lists Notes in the open section and opens it without unlocking anything', () => {
    render(<App />)
    const link = within(sidebar()).getByRole('link', { name: 'Notes' })
    expect(link).toHaveAttribute('href', `#/notes/${SECTIONS[0].id}`)
  })

  it('keeps what you write, per section, apart from lesson progress', async () => {
    history.replaceState(null, '', `#/notes/${SECTIONS[0].id}`)
    const first = render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: `${SECTIONS[0].title} notes` })).toBeInTheDocument()
    await userEvent.type(box(), 'lesson 3 reads badly')
    first.unmount()
    render(<App />)
    expect(box()).toHaveValue('lesson 3 reads badly')
    expect(localStorage.getItem(NOTES_KEY)).toContain('lesson 3 reads badly')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('gathers every written section for copying', () => {
    localStorage.setItem(NOTES_KEY, JSON.stringify({ [SECTIONS[1].id]: 'too long', [SECTIONS[0].id]: 'good' }))
    expect(allNotes(SECTIONS)).toBe(`## ${SECTIONS[0].title}\ngood\n\n## ${SECTIONS[1].title}\ntoo long`)
  })

  it('uploads notes written before there was a database, once the password is given', async () => {
    const server = fakeServer({})
    saveNote(SECTIONS[0].id, 'written earlier')
    history.replaceState(null, '', `#/notes/${SECTIONS[0].id}`)
    render(<App />)
    await userEvent.type(screen.getByLabelText('Notes password'), 'secret{Enter}')
    expect(await screen.findByText('Saved to the database ✓')).toBeInTheDocument()
    expect(server[SECTIONS[0].id]).toBe('written earlier')
  })

  it('saves what you type to the database and shows what is already there', async () => {
    const server = fakeServer({ [SECTIONS[0].id]: 'from my other computer' })
    localStorage.setItem(TOKEN_KEY, 'secret')
    history.replaceState(null, '', `#/notes/${SECTIONS[0].id}`)
    render(<App />)
    await waitFor(() => expect(box()).toHaveValue('from my other computer'))
    await userEvent.type(box(), '!')
    await waitFor(() => expect(server[SECTIONS[0].id]).toBe('from my other computer!'), { timeout: 3000 })
  })

  it('refills an emptied database instead of wiping the browser copy', async () => {
    const server = fakeServer({})
    saveNote(SECTIONS[0].id, 'mine')
    await syncNotes('secret', [SECTIONS[0].id])
    for (const k of Object.keys(server)) delete server[k]
    await syncNotes('secret', [SECTIONS[0].id])
    expect(loadNote(SECTIONS[0].id)).toBe('mine')
    expect(server[SECTIONS[0].id]).toBe('mine')
  })

  it('keeps both texts when browser and database changed apart', async () => {
    const server = fakeServer({ [SECTIONS[0].id]: 'theirs' })
    saveNote(SECTIONS[0].id, 'mine')
    await syncNotes('secret', [SECTIONS[0].id])
    expect(server[SECTIONS[0].id]).toBe('theirs\n\nmine')
    expect(loadNote(SECTIONS[0].id)).toBe('theirs\n\nmine')
  })
})

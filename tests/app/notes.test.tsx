import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../src/app/App'
import { SECTIONS } from '../../src/lessons'
import { STORAGE_KEY } from '../../src/progress/store'
import { NOTES_KEY, allNotes } from '../../src/progress/notes'

const sidebar = () => screen.getByRole('complementary', { name: 'Lessons' })
const box = () => screen.getByRole('textbox', { name: /notes/i })

beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '/') })
afterEach(() => { history.replaceState(null, '', '/') })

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
})

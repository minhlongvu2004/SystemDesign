import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../src/app/App'
import { LESSONS, SECTIONS } from '../../src/lessons'
import { STORAGE_KEY } from '../../src/progress/store'

const basics = LESSONS.filter(l => l.section === 'scaling-basics')
const further = LESSONS.filter(l => l.section === 'going-further')
const ALL = [true, true, true, true, true, true]

function seed(accepted: number) {
  const lessons: Record<string, unknown> = {}
  LESSONS.slice(0, accepted).forEach(l => { lessons[l.id] = { parts: ALL, accepted: true } })
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, lessons }))
}

const sectionRow = (title: string) => screen.getByRole('button', { name: new RegExp(title) })
const sidebar = () => screen.getByRole('complementary', { name: 'Lessons' })

beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '/') })
afterEach(() => { history.replaceState(null, '', '/') })

describe('app shell', () => {
  it('shows the brand, overall progress and every section', () => {
    render(<App />)
    expect(within(sidebar()).getByRole('link', { name: /Sysdesign/ })).toHaveAttribute('href', '#/')
    expect(within(sidebar()).getByText(`of ${LESSONS.length}`, { exact: false })).toBeInTheDocument()
    for (const s of SECTIONS) expect(sectionRow(s.title)).toBeInTheDocument()
  })

  it('opens the section holding the current lesson, listing lesson names only', () => {
    seed(basics.length + 1)
    render(<App />)
    expect(sectionRow('Going further')).toHaveAttribute('aria-expanded', 'true')
    expect(sectionRow('Scaling basics')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('heading', { level: 1, name: 'Going further' })).toBeInTheDocument()
    expect(within(sidebar()).getByRole('link', { name: `${further[1].title}, up next` })).toBeInTheDocument()
  })

  it('switches sections from the sidebar and folds the open one on a second click', async () => {
    render(<App />)
    await userEvent.click(sectionRow('Going further'))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Going further' })).toBeInTheDocument())
    expect(sectionRow('Going further')).toHaveAttribute('aria-expanded', 'true')
    expect(sectionRow('Scaling basics')).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(sectionRow('Going further'))
    expect(sectionRow('Going further')).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(sectionRow('Going further'))
    expect(sectionRow('Going further')).toHaveAttribute('aria-expanded', 'true')
  })

  it('sends a locked lesson in the sidebar to its briefing on the map', () => {
    render(<App />)
    expect(within(sidebar()).getByRole('link', { name: `${basics[3].title}, locked` })).toHaveAttribute('href', `#/map/scaling-basics/${basics[3].id}`)
  })

  it('keeps the selected waypoint in the address', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^Waypoint 2 of ${basics.length}`) }))
    expect(location.hash).toBe(`#/map/scaling-basics/${basics[1].id}`)
    expect(screen.getByRole('heading', { level: 2, name: basics[1].title })).toBeInTheDocument()
  })

  it('opens a map link with that waypoint selected', () => {
    history.replaceState(null, '', `/#/map/scaling-basics/${basics[4].id}`)
    render(<App />)
    expect(screen.getByRole('heading', { level: 2, name: basics[4].title })).toBeInTheDocument()
  })

  it('opens every waypoint with ?unlockAll', () => {
    history.replaceState(null, '', '/?unlockAll')
    render(<App />)
    const names = screen.getAllByRole('button', { name: /^Waypoint / }).map(b => b.getAttribute('aria-label'))
    expect(names.some(n => /locked/.test(n ?? ''))).toBe(false)
    expect(names[1]).toMatch(/, open, 0 of 6 parts$/)
  })
})

describe('lesson page in the app', () => {
  it('has a way back to its spot on the map and a trail strip', () => {
    seed(2)
    history.replaceState(null, '', `/#/lesson/${basics[2].id}/2`)
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: basics[2].title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Map' })).toHaveAttribute('href', `#/map/scaling-basics/${basics[2].id}`)
    const strip = screen.getByRole('navigation', { name: 'Scaling basics trail' })
    expect(within(strip).getByRole('link', { name: /See full map/ })).toHaveAttribute('href', `#/map/scaling-basics/${basics[2].id}`)
    expect(within(strip).getByRole('link', { name: new RegExp(`^Waypoint 1 of ${basics.length}, ${basics[0].title}, done`) })).toHaveAttribute('href', `#/lesson/${basics[0].id}/0`)
    expect(within(strip).getByText(basics[2].title)).toBeInTheDocument()
    expect(within(strip).queryByRole('link', { name: new RegExp(basics[3].title) })).toBeNull()
    expect(screen.getByRole('tab', { name: /Build/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('sends a locked lesson link home with a note', () => {
    history.replaceState(null, '', `/#/lesson/${basics[3].id}`)
    render(<App />)
    expect(screen.getByText('Finish the lessons before it to unlock this one.')).toBeInTheDocument()
  })
})

describe('sidebar drawer', () => {
  it('opens from the menu button, moves focus in, and closes with Escape', async () => {
    render(<App />)
    const menu = screen.getByRole('button', { name: 'Lessons menu' })
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    expect(sidebar()).toContainElement(document.activeElement as HTMLElement)
    await userEvent.keyboard('{Escape}')
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(menu).toHaveFocus()
  })
})

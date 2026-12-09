import { describe, it, expect, vi } from 'vitest'
import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HomePage } from '../../src/home/HomePage'
import { LESSONS, SECTIONS } from '../../src/lessons'
import { emptyProgress, type Progress } from '../../src/progress/store'
import { lessonHash } from '../../src/app/route'

const SEC = 'scaling-basics'
const basics = LESSONS.filter(l => l.section === SEC)
const ALL = [true, true, true, true, true, true]

function progress(): Progress {
  const p = emptyProgress()
  p.lessons[basics[0].id] = { parts: ALL, accepted: true, quizBest: 100 }
  p.lessons[basics[1].id] = { parts: [true, true, true, true, true, false], accepted: true }
  p.lessons[basics[2].id] = { parts: [true, true, false, false, false, false], accepted: false }
  return p
}

function Harness({ p = progress(), start }: { p?: Progress; start?: string }) {
  const [sel, setSel] = useState(start)
  return <HomePage lessons={LESSONS} sections={SECTIONS} progress={p} sectionId={SEC} selected={sel} onSelect={setSel} />
}

const pins = () => screen.getAllByRole('button', { name: /^Waypoint / })
const briefing = () => screen.getByRole('region', { name: /./ })

describe('section map', () => {
  it('draws one pin per lesson, numbered within the section, with its state', () => {
    render(<Harness />)
    expect(pins()).toHaveLength(basics.length)
    expect(pins()[0]).toHaveAccessibleName(`Waypoint 1 of ${basics.length}, ${basics[0].title}, done, 6 of 6 parts`)
    expect(pins()[2]).toHaveAccessibleName(`Waypoint 3 of ${basics.length}, ${basics[2].title}, in progress, 2 of 6 parts`)
    expect(pins()[3]).toHaveAccessibleName(new RegExp(`Waypoint 4 of ${basics.length}, ${basics[3].title}, locked`))
  })

  it('shows the header stats from the lesson times', () => {
    render(<Harness />)
    expect(screen.getByRole('heading', { level: 1, name: 'Scaling basics' })).toBeInTheDocument()
    expect(screen.getByText('2/6 waypoints')).toBeInTheDocument()
    expect(screen.getByText(/min to summit/)).toBeInTheDocument()
  })

  it('selects the current lesson by default and briefs it', () => {
    render(<Harness />)
    expect(pins()[2]).toHaveAttribute('aria-pressed', 'true')
    const b = briefing()
    expect(within(b).getByRole('heading', { name: basics[2].title })).toBeInTheDocument()
    expect(within(b).getByText(basics[2].brief.job)).toBeInTheDocument()
    expect(within(b).getByText(/Waypoint 3 · Moderate/)).toBeInTheDocument()
    expect(within(b).getByRole('link', { name: /Continue at Build/ })).toHaveAttribute('href', lessonHash(basics[2].id, 2))
  })

  it('opens the lesson at a part from the part list', () => {
    render(<Harness />)
    expect(within(briefing()).getByRole('link', { name: /^Math:/ })).toHaveAttribute('href', lessonHash(basics[2].id, 4))
  })

  it('selecting a pin updates the briefing', async () => {
    render(<Harness />)
    await userEvent.click(pins()[0])
    expect(within(briefing()).getByRole('heading', { name: basics[0].title })).toBeInTheDocument()
    expect(within(briefing()).getByRole('link', { name: /Review/ })).toHaveAttribute('href', lessonHash(basics[0].id, 0))
    expect(within(briefing()).getByText('Best 100%')).toBeInTheDocument()
  })

  it('previews a locked lesson with a disabled button', async () => {
    render(<Harness start={basics[4].id} />)
    const b = briefing()
    expect(within(b).getByRole('button', { name: `Finish ${basics[2].title} to unlock` })).toBeDisabled()
    expect(within(b).queryByRole('link', { name: /^Problem:/ })).toBeNull()
  })

  it('offers the next waypoint, and the summit on the last one', async () => {
    render(<Harness start={basics[0].id} />)
    await userEvent.click(within(briefing()).getByRole('button', { name: `${basics[1].title} →` }))
    expect(within(briefing()).getByRole('heading', { name: basics[1].title })).toBeInTheDocument()
    await userEvent.click(pins()[basics.length - 1])
    expect(within(briefing()).getByText(/Summit: finishing this completes Scaling basics/)).toBeInTheDocument()
  })

  it('resumes the current lesson at its next part', () => {
    render(<Harness />)
    expect(screen.getByRole('link', { name: `Resume ${basics[2].title} →` })).toHaveAttribute('href', lessonHash(basics[2].id, 2))
  })

  it('says Start for a fresh learner, with every later lesson locked', () => {
    render(<Harness p={emptyProgress()} />)
    expect(pins()[0]).toHaveAccessibleName(/up next, 0 of 6 parts/)
    expect(pins().slice(1).every(p => /locked/.test(p.getAttribute('aria-label') ?? ''))).toBe(true)
    expect(within(briefing()).getByRole('link', { name: 'Start →' })).toHaveAttribute('href', lessonHash(basics[0].id, 0))
  })

  it('shows a route note that can be dismissed', async () => {
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={emptyProgress()} sectionId={SEC} note="That lesson doesn’t exist yet." onSelect={vi.fn()} />)
    expect(screen.getByText('That lesson doesn’t exist yet.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('That lesson doesn’t exist yet.')).toBeNull()
  })
})

describe('section map by keyboard', () => {
  it('moves between waypoints with the arrow keys and selects with Enter', async () => {
    render(<Harness />)
    pins()[2].focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(pins()[3]).toHaveFocus()
    expect(pins()[3]).toHaveAttribute('aria-pressed', 'true')
    expect(within(briefing()).getByRole('heading', { name: basics[3].title })).toBeInTheDocument()
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(pins()[1]).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(pins()[0]).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(pins()[basics.length - 1]).toHaveFocus()
  })

  it('keeps only the selected pin in the Tab order', () => {
    render(<Harness />)
    expect(pins().filter(p => p.tabIndex === 0)).toEqual([pins()[2]])
  })

  it('selects a pin with Enter or Space', async () => {
    const onSelect = vi.fn()
    render(<HomePage lessons={LESSONS} sections={SECTIONS} progress={progress()} sectionId={SEC} onSelect={onSelect} />)
    pins()[2].focus()
    await userEvent.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledWith(basics[2].id)
    await userEvent.keyboard(' ')
    expect(onSelect).toHaveBeenCalledTimes(2)
  })
})

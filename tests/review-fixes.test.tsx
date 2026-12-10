import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LessonPage } from '../src/lesson/LessonPage'
import { loadBalancing } from '../src/lessons/load-balancing'
import { parseHash } from '../src/app/route'
import { emptyProgress, loadProgress, STORAGE_KEY } from '../src/progress/store'
import { sanitizeDesign } from '../src/lessons/designs'
import { initialLessonState } from '../src/lesson/useLessonState'
import { fitCanvas } from '../src/lesson/useSimulation'
import { createWorld, stepWorld, setTraffic, liveStats } from '../src/sim/world'
import { direct, server } from './sim/helpers'
import { FakeStorage } from './fakeStorage'

describe('final review fixes', () => {
  it('marks Build and Submit done when a submit is accepted', async () => {
    const onPartDone = vi.fn()
    render(<LessonPage lesson={loadBalancing} saved={{ design: { small: 4, medium: 0, big: 0, lb: true, rule: 'rr' } }} onPartDone={onPartDone} />)
    await userEvent.click(screen.getByRole('tab', { name: /Build/ }))
    await userEvent.click(screen.getByRole('button', { name: /Submit: run 5 hidden cases/ }))
    await userEvent.click(screen.getByRole('button', { name: /Skip animation/ }))
    await screen.findByText('✅ Accepted')
    expect(onPartDone).toHaveBeenCalledWith(2)
    expect(onPartDone).toHaveBeenCalledWith(3)
  })

  it('sends a badly encoded lesson link home instead of crashing', () => {
    expect(parseHash('#/lesson/%E0%A4%A', [loadBalancing], emptyProgress())).toEqual({ page: 'home', note: 'That lesson doesn’t exist yet.' })
  })

  it('repairs saved lesson entries with missing or wrong fields', () => {
    const s = new FakeStorage()
    s.setItem(STORAGE_KEY, JSON.stringify({ version: 1, lessons: { a: {}, b: { parts: 'x', accepted: 'yes' }, c: { parts: [true, false, false, false, false, false], accepted: true } } }))
    const p = loadProgress(s)
    expect(p.lessons.a).toEqual({ parts: [false, false, false, false, false, false], accepted: false })
    expect(p.lessons.b).toEqual({ parts: [false, false, false, false, false, false], accepted: false })
    expect(p.lessons.c.accepted).toBe(true)
  })

  it('falls back to the starting design when a saved design is invalid', () => {
    const start = loadBalancing.build.start
    expect(sanitizeDesign(loadBalancing, { small: 'x', medium: 0, big: 0, lb: false, rule: 'rr' })).toEqual(start)
    expect(sanitizeDesign(loadBalancing, { small: -1, medium: 0, big: 0, lb: false, rule: 'rr' })).toEqual(start)
    expect(sanitizeDesign(loadBalancing, { small: 4, medium: 0, big: 0, lb: true })).toEqual(start)
    expect(sanitizeDesign(loadBalancing, { small: 4, medium: 0, big: 0, lb: true, rule: 'least' })).toEqual({ small: 4, medium: 0, big: 0, lb: true, rule: 'least' })
    expect(initialLessonState(loadBalancing, { design: { small: NaN } as never }).design).toEqual(start)
  })

  it('counts network + one fixed work time in a quiet server's reply time, whatever its size', () => {
    // engine fidelity fix (2026-12-10): reply time = queue wait + WORK_S, no longer the dot's 50/capacity occupancy
    const w = createWorld(direct(server('a', 1000)), 1)
    setTraffic(w, 100)
    for (let i = 0; i < 600; i++) stepWorld(w)
    const ms = liveStats(w).ms!
    expect(ms).toBeGreaterThan(48)
    expect(ms).toBeLessThan(60)
  })

  it('does not reallocate the canvas every frame at fractional zoom', () => {
    const old = window.devicePixelRatio
    Object.defineProperty(window, 'devicePixelRatio', { value: 1.1, configurable: true })
    const c = document.createElement('canvas')
    fitCanvas(c, 760, 420)
    let sets = 0
    const proto = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width')!
    Object.defineProperty(c, 'width', { get: () => proto.get!.call(c), set: v => { sets++; proto.set!.call(c, v) } })
    fitCanvas(c, 760, 420)
    expect(sets).toBe(0)
    Object.defineProperty(window, 'devicePixelRatio', { value: old, configurable: true })
  })
})

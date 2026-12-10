import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { H, STEP, W } from '../sim/constants'
import { createShownWorld, createWorld, liveStats, setTraffic as setWorldTraffic, stepWorld } from '../sim/world'
import { gradeAll, startRun as beginRun, stepRun, type Run, type RunOptions } from '../sim/runner'
import type { CaseEvent, LiveStats, Topology, World } from '../sim/types'
import { drawWorld } from '../render/drawWorld'
import { drawChart, type Sample } from '../render/drawChart'
import { createMoodTracker, moodTarget, type Mood } from '../render/mood'

export const CHART_W = 760
export const CHART_H = 120
const MAX_STEPS_PER_FRAME = 15
const MAX_FRAME_S = 0.25
const STATS_EVERY_S = 0.2

/** How many fixed steps to run for one animation frame. Big gaps (background tabs) are capped. */
export function frameSteps(accumulator: number, frameDt: number): { steps: number; accumulator: number } {
  let acc = accumulator + Math.min(Math.max(frameDt, 0), MAX_FRAME_S)
  const steps = Math.min(MAX_STEPS_PER_FRAME, Math.floor(acc / STEP + 1e-9))
  acc -= steps * STEP
  return { steps, accumulator: Math.min(Math.max(acc, 0), STEP) }
}

export interface ShowOptions {
  traffic?: number
  events?: CaseEvent[]
  seed?: number
}

export interface SimController {
  canvasRef: RefObject<HTMLCanvasElement | null>
  chartRef: RefObject<HTMLCanvasElement | null>
  show(t: Topology, opts?: ShowOptions): void
  setTraffic(v: number): void
  startRun(o: RunOptions): void
  stopRun(): void
  skipRun(): void
  /** latest run (re-renders when a case starts or finishes, or the run ends) */
  run: Run | null
  stats: LiveStats
  /** current traffic and simulation time, refreshed with stats */
  traffic: number
  time: number
  samples: Sample[]
  boundaries: number[]
}

const EMPTY: LiveStats = { served: 0, dropped: 0, dropPct: 0, ms: null }
const EMPTY_TOPOLOGY: Topology = { colX: [80, 320, 620], nodes: [] }

/**
 * Size the canvas's pixels to the size it is shown at (times the screen's pixel density), so the drawing stays sharp at any width.
 * Drawing code keeps using w × h units. An absolutely placed canvas (the lesson page's fit-to-screen layout) is scaled to fit
 * inside its parent box, keeping its shape; otherwise its CSS width decides and the height follows.
 */
export function fitCanvas(c: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const ctx = c.getContext('2d')
  if (!ctx) return null
  const r = window.devicePixelRatio || 1
  let cssW = c.clientWidth || w
  const box = c.parentElement
  if (box && getComputedStyle(c).position === 'absolute' && box.clientWidth > 0 && box.clientHeight > 0) {
    const s = Math.min(box.clientWidth / w, box.clientHeight / h)
    cssW = w * s
    const sw = `${Math.floor(cssW)}px`, sh = `${Math.floor(h * s)}px`
    if (c.style.width !== sw || c.style.height !== sh) { c.style.width = sw; c.style.height = sh }
  } else if (c.style.width) {
    c.style.width = ''
    c.style.height = ''
  }
  const pw = Math.max(1, Math.round(cssW * r)), ph = Math.max(1, Math.round((cssW * h / w) * r))
  if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph }
  ctx.setTransform(pw / w, 0, 0, ph / h, 0, 0)
  return ctx
}

function bannerFor(r: Run): string {
  if (r.done) return r.opts.mode === 'submit' ? (r.accepted ? 'All cases passed' : 'Stopped at first failure') : ''
  return `${r.opts.mode === 'submit' ? 'Hidden case' : 'Example'} ${r.index + 1}: ${r.opts.cases[r.index].name}`
}

/** `tailMood`: shoppers react to the slowest 5% (for lessons graded on p95). */
export function useSimulation(tailMood = false): SimController {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const chartRef = useRef<HTMLCanvasElement | null>(null)
  const world = useRef<World>(createWorld(EMPTY_TOPOLOGY, 1))
  const runRef = useRef<Run | null>(null)
  const samples = useRef<Sample[]>([])
  const boundaries = useRef<number[]>([])
  const mood = useRef(createMoodTracker())
  const moodNow = useRef<Mood>(0)
  const tailRef = useRef(tailMood)
  useEffect(() => { tailRef.current = tailMood }, [tailMood])
  const [run, setRun] = useState<Run | null>(null)
  const [live, setLive] = useState({ stats: EMPTY, traffic: 0, time: 0 })

  const current = () => runRef.current?.world ?? world.current

  const publishRun = () => setRun(runRef.current ? { ...runRef.current } : null)

  const show = useCallback((t: Topology, o: ShowOptions = {}) => {
    runRef.current = null
    world.current = createShownWorld(t, o.seed ?? 1, o.events)
    if (o.traffic) setWorldTraffic(world.current, o.traffic)
    setRun(null)
  }, [])

  const setTraffic = useCallback((v: number) => setWorldTraffic(current(), v), [])

  const startRun = useCallback((o: RunOptions) => {
    runRef.current = beginRun(o)
    if (o.mode === 'submit') { samples.current = []; boundaries.current = [0] }
    publishRun()
  }, [])

  const stopRun = useCallback(() => {
    if (!runRef.current) return
    world.current = runRef.current.world
    setWorldTraffic(world.current, 0)
    runRef.current = null
    setRun(null)
  }, [])

  const skipRun = useCallback(() => {
    const r = runRef.current
    if (!r || r.done) return
    runRef.current = gradeAll(r.opts)
    publishRun()
  }, [])

  useEffect(() => {
    if (typeof requestAnimationFrame !== 'function') return
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    let acc = 0, last = performance.now(), statsAcc = 0, id = 0
    const frame = (t: number) => {
      const dt = (t - last) / 1000
      last = t
      const f = frameSteps(acc, dt)
      acc = f.accumulator
      for (let i = 0; i < f.steps; i++) {
        const r = runRef.current
        if (r && !r.done) {
          const before = r.index
          stepRun(r)
          if (r.index !== before || r.done) {
            if (r.opts.mode === 'submit' && !r.done) boundaries.current.push(samples.current.length)
            if (r.done) setWorldTraffic(r.world, 0)
            publishRun()
          }
        } else stepWorld(current())
        statsAcc += STEP
        if (statsAcc >= STATS_EVERY_S) {
          statsAcc = 0
          const w = current(), s = liveStats(w)
          setLive({ stats: s, traffic: w.traffic, time: w.now })
          if (r && !r.done && r.opts.mode === 'submit') {
            samples.current.push({ traffic: w.traffic, served: s.served, dropped: s.dropped })
            const cctx = chartRef.current && fitCanvas(chartRef.current, CHART_W, CHART_H)
            if (cctx) drawChart(cctx, samples.current, boundaries.current, CHART_W, CHART_H)
          }
        }
      }
      moodNow.current = mood.current.update(moodTarget(liveStats(current()), tailRef.current), Math.min(dt, 0.1), current())
      const ctx = canvasRef.current && fitCanvas(canvasRef.current, W, H)
      if (ctx) drawWorld(ctx, current(), { mood: moodNow.current, reducedMotion: reduced, banner: runRef.current ? bannerFor(runRef.current) : undefined })
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [])

  return useMemo(
    () => ({
      canvasRef, chartRef, show, setTraffic, startRun, stopRun, skipRun, run,
      stats: live.stats, traffic: live.traffic, time: live.time,
      samples: samples.current, boundaries: boundaries.current,
    }),
    [show, setTraffic, startRun, stopRun, skipRun, run, live],
  )
}

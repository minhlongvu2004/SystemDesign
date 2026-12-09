import { NET_MS, REQ_PER_DOT, STEP } from './constants'
import { createWorld, p95Ms, setBots, setTraffic, stepWorld } from './world'
import type { CaseEvent, Topology, World } from './types'

export interface TrafficCase {
  name: string
  desc: string
  /** req/s this case needs (used by hints) */
  need: number
  /** case length in seconds */
  dur: number
  /** measuring starts this many seconds into the case */
  from: number
  /** traffic (req/s) at t seconds into the case */
  at(t: number): number
  events?: CaseEvent[]
  /** bot traffic during this case (none if left out) */
  bots?: { rate: number; clients: number }
  /** requests per second one real shopper sends in this case */
  perShopper?: number
  /** share of requests that are writes in this case */
  writeShare?: number
  /** this case allows a different share of failures than the lesson's default (e.g. while a part is down on purpose) */
  maxFailPct?: number
  /** this case's reply-time limit instead of the lesson's (ms); null: no limit in this case */
  maxMs?: number | null
  /** most requests that may be answered and then lost (see NodeSpec.copies) in this case, instead of the lesson's default */
  maxLost?: number
}

export interface CaseResult {
  pass: boolean
  failPct: number
  /** average reply time (ms) while measuring, or null if nothing was served */
  ms: number | null
  served: number
  dropped: number
  /** server-seconds the autoscaler's extra servers were on during the whole case */
  spareSec: number
  /** requests answered and then lost when a database died before copying them, over the whole case */
  lost?: number
  /** share of writes (e.g. checkouts) that failed while measuring; only when the run grades it */
  writeFailPct?: number
  /** writes carried out twice (a retry of a request that had already gone through), over the whole case; only when the run grades it */
  dup?: number
  /** reply time 95% of requests beat while measuring (ms); only when the run grades it */
  p95?: number | null
}

export interface RunOptions {
  mode: 'examples' | 'submit'
  cases: TrafficCase[]
  topology: Topology
  seed: number
  maxFailPct: number
  /** if set, a case also fails when the average reply time is above this (ms) */
  maxMs?: number
  /** if set, a case also fails when more requests than this were answered and then lost */
  maxLost?: number
  /** if set, a case also fails when the slowest 5% of replies take longer than this (ms) */
  maxP95?: number
  /** if set, a case also fails when this share of writes (or more) failed, whatever happened to reads */
  maxWriteFailPct?: number
  /** if set, a case also fails when more writes than this were carried out twice */
  maxDup?: number
}

export interface Run {
  opts: RunOptions
  index: number
  elapsed: number
  world: World
  results: CaseResult[]
  done: boolean
  failedAt: number | null
  accepted: boolean
  /** counters at the moment measuring started in the current case */
  mark: World['counters'] | null
  /** how many reply times were already recorded when measuring started */
  waitMark: number
}

function freshWorld(o: RunOptions, i: number): World {
  const c = o.cases[i]
  const w = createWorld(o.topology, o.seed + i, c?.events)
  if (c?.bots) setBots(w, c.bots.rate, c.bots.clients)
  if (c?.perShopper) w.shopperPerClient = c.perShopper
  if (c?.writeShare != null) w.writeShare = c.writeShare
  if (o.maxP95 != null) w.waits = []
  return w
}

export function startRun(opts: RunOptions): Run {
  return {
    opts, index: 0, elapsed: 0, world: freshWorld(opts, 0), results: [],
    done: opts.cases.length === 0, failedAt: null, accepted: false, mark: null, waitMark: 0,
  }
}

/** Advance the run by one STEP: traffic follows the case, then the world steps; grade at the end of each case. */
export function stepRun(r: Run): void {
  if (r.done) return
  const c = r.opts.cases[r.index]
  setTraffic(r.world, c.at(r.elapsed))
  stepWorld(r.world)
  r.elapsed += STEP
  if (!r.mark && r.elapsed >= c.from) { r.mark = { ...r.world.counters }; r.waitMark = r.world.waits?.length ?? 0 }
  if (r.elapsed < c.dur) return

  const m = r.mark ?? { served: 0, dropped: 0, waitSum: 0, lost: 0, dup: 0, wServed: 0, wDropped: 0 }
  const served = r.world.counters.served - m.served
  const dropped = r.world.counters.dropped - m.dropped
  const failPct = dropped / Math.max(1, served + dropped)
  const ms = served ? ((r.world.counters.waitSum - m.waitSum) / served) * 1000 + NET_MS : null
  const maxMs = c.maxMs === null ? undefined : (c.maxMs ?? r.opts.maxMs)
  const slow = maxMs != null && (ms == null || ms > maxMs)
  // lost requests count over the whole case: a database usually dies before measuring starts
  const lost = r.world.counters.lost * REQ_PER_DOT
  const maxLost = c.maxLost ?? r.opts.maxLost
  const p95 = r.world.waits ? p95Ms(r.world.waits.slice(r.waitMark)) : undefined
  const slowTail = r.opts.maxP95 != null && (p95 == null || p95 > r.opts.maxP95)
  const dup = r.world.counters.dup * REQ_PER_DOT
  const wS = r.world.counters.wServed - m.wServed, wD = r.world.counters.wDropped - m.wDropped
  const writeFailPct = wD / Math.max(1, wS + wD)
  const writesBad = r.opts.maxWriteFailPct != null && (writeFailPct >= r.opts.maxWriteFailPct || wS === 0)
  const pass = failPct < (c.maxFailPct ?? r.opts.maxFailPct) && served > 0 && !slow && !slowTail && (maxLost == null || lost <= maxLost) && (r.opts.maxDup == null || dup <= r.opts.maxDup) && !writesBad
  r.results.push({ pass, failPct, ms, served, dropped, spareSec: r.world.spareSec, ...(r.world.recentServes ? { lost } : {}), ...(p95 !== undefined ? { p95 } : {}), ...(r.opts.maxDup != null ? { dup } : {}), ...(r.opts.maxWriteFailPct != null ? { writeFailPct } : {}) })

  if (!pass && r.opts.mode === 'submit') {
    r.done = true
    r.failedAt = r.index
    return
  }
  if (r.index + 1 >= r.opts.cases.length) {
    r.done = true
    r.accepted = r.opts.mode === 'submit' && r.results.every(x => x.pass)
    return
  }
  r.index++
  r.elapsed = 0
  r.mark = null
  r.waitMark = 0
  r.world = freshWorld(r.opts, r.index)
}

/** Run every case to the end without drawing anything. */
export function gradeAll(opts: RunOptions): Run {
  const r = startRun(opts)
  while (!r.done) stepRun(r)
  return r
}

import type { BlockBehavior } from './index'
import { QUEUE_MIN_DOTS, REQ_PER_DOT, STEP, TIMEOUT_S, WORK_S } from '../constants'
import { IN_COLOR, breakerFail, callPermit, eachHeld, guarded, holdDone, nextHop, poolUsed, recordDrop, recordServe, retryOrDrop, sendRequest } from '../ops'
import type { Client, Hold, NodeId, ServerState, World } from '../types'

/** A request reached its end: served, or wasted because the shopper had already given up. */
function finish(w: World, id: NodeId, total: number, client: Client, write: boolean, tries: number, hold?: Hold, done?: boolean): void {
  if (hold?.dead) return // the caller gave up on it earlier and already counted it as failed
  if (done && write) { w.counters.dup++; (w.nodes[id] as ServerState).lastDup = w.now } // this write was already carried out once: now it's done twice
  const timeout = w.topology.nodes.find(n => n.kind === 'shoppers')?.timeoutS
  if (timeout != null && client === 'shopper' && total > timeout) {
    if (hold && !hold.counted) { hold.counted = true; breakerFail(w, hold.id, hold) }
    return retryOrDrop(w, w.pos[id], id, { acc: total, tries, write, client, done: true }) // the shopper gave up, but the work was done
  }
  recordServe(w, id, total, client, write)
  if (hold) holdDone(w, hold)
}

/** A caller with a pool, a call timeout or a breaker: give up on slow calls, and let the breaker move between its states. */
function watchCalls(w: World, id: NodeId): void {
  const spec = w.specs[id], s = w.nodes[id] as ServerState, g = s.guard, b = spec.breaker
  eachHeld(w, id, h => {
    if (h.dead) return
    const age = w.now - h.at
    // a call still unanswered after the breaker's slow limit counts as a failure, but the caller keeps waiting
    if (b && !h.counted && age > Math.min(b.slowS, spec.callTimeoutS ?? Infinity)) { h.counted = true; breakerFail(w, id, h) }
    if (spec.callTimeoutS != null && age > spec.callTimeoutS) {
      h.dead = true
      recordDrop(w, w.pos[id]) // the shopper sees an error (not a sign that this server is overloaded)
    }
  })
  if (!b) return
  if (g.state === 'open' && w.now - g.openedAt >= b.cooldownS) { g.state = 'half'; g.trial = false }
  // a trial that vanished must not block the breaker forever
  if (g.state === 'half' && g.trial && w.now - g.trialAt > b.cooldownS + (spec.callTimeoutS ?? 1)) g.trial = false
}

/**
 * A server (or database): one worker, a first-in-first-out queue, and a time-based queue limit (at least QUEUE_MIN_DOTS).
 * Each dot takes REQ_PER_DOT / capacity of the worker's time, but reports queue wait + WORK_S as its reply time.
 * With a next hop (spec.to) it passes finished requests on instead of replying.
 * Opt-in extras: a pool, a call timeout and a circuit breaker (see NodeSpec), and the 'lag' event.
 */
export const server: BlockBehavior = {
  create: spec => {
    const capacity = spec.capacity ?? 1000
    return {
      kind: 'server', capacity,
      service: REQ_PER_DOT / capacity,
      qmax: Math.max(QUEUE_MIN_DOTS, Math.round((TIMEOUT_S * capacity) / REQ_PER_DOT)),
      queue: [], busy: null, freeAt: 0, inflight: 0, util: 0, bootAt: 0,
      lag: 0, lagAt: 0, lagging: [], lastDup: -9, guard: { state: 'closed', fails: [], openedAt: -9, trial: false, trialAt: -9 },
      alive: true, killedAt: null, detected: false, lastDrop: -9, lastServe: -9,
    }
  },

  receive: (w, id, dot) => {
    const s = w.nodes[id] as ServerState
    // a balancer counted this dot as on its way here
    if (dot.source && (w.specs[dot.source].kind === 'balancer' || w.specs[dot.source].kind === 'queue')) s.inflight = Math.max(0, s.inflight - 1)
    if (dot.hold?.dead) return // the caller already gave up on it and counted it
    const client = dot.client ?? 'shopper'
    const pool = w.specs[id].pool
    if (!s.alive || s.queue.length >= s.qmax || (pool != null && poolUsed(w, id) >= pool)) return retryOrDrop(w, dot.to, id, dot)
    // a repeat of a request this server already carried out: hand back the saved answer instead of doing it again
    if (dot.done && w.specs[id].dedupe && !w.specs[id].to?.length) return recordServe(w, id, dot.acc ?? 0, client, dot.write)
    s.queue.push({ enq: w.now, acc: dot.acc ?? 0, client, write: dot.write === true, tries: dot.tries ?? 0, hold: dot.hold, ...(dot.done ? { done: true } : {}) })
  },

  step: (w, id) => {
    const s = w.nodes[id] as ServerState
    if (!s.alive) return
    const spec = w.specs[id]
    if (guarded(spec)) watchCalls(w, id)
    if (s.lagging.length) {
      const due = s.lagging.filter(l => w.now >= l.end)
      if (due.length) {
        s.lagging = s.lagging.filter(l => w.now < l.end)
        for (const l of due) finish(w, id, l.total, l.client, l.write, l.tries, l.hold, l.done)
      }
    }
    // busy %: the share of this step the worker spent working, not a yes/no sample at the step's end
    const t0 = w.now - STEP
    const worked = (start: number, end: number) => Math.max(0, Math.min(end, w.now) - Math.max(start, t0))
    let busyFor = 0
    for (let g = 0; g < 40; g++) {
      if (s.busy && w.now >= s.busy.end) {
        const b = s.busy
        busyFor += worked(b.start, b.end)
        // reply time: time spent waiting in line + a fixed work time (the dot's occupancy is throughput, not latency)
        const total = b.acc + (b.start - b.enq) + (spec.workS ?? WORK_S)
        const wt = spec.writeTo
        const next = b.write && wt && w.specs[wt] ? wt : nextHop(w, id)
        if (next && w.specs[next]) {
          if (!b.hold?.dead) {
            // a calling server keeps a pool slot for the request until the answer comes back
            let hold: Hold | undefined = b.hold
            const permit = guarded(spec) && b.client !== 'job' ? callPermit(w, id) : 'go'
            if (guarded(spec) && permit !== 'blocked') hold = { id, at: w.now, dead: false, trial: permit === 'trial' }
            if (permit === 'blocked') recordDrop(w, w.pos[id], undefined, b.client, b.write) // the breaker is open: fail at once, don't wait
            else { sendRequest(w, id, next, spec.color ?? IN_COLOR, 0, total, b.client, b.write, b.tries, hold, b.done); s.lastServe = w.now }
          }
        }
        else if (spec.to?.length) recordDrop(w, w.pos[id], id, b.client, b.write) // everything after it is down
        else if (s.lag > 0) s.lagging.push({ end: w.now + s.lag, total: total + s.lag, client: b.client, write: b.write, tries: b.tries, hold: b.hold, ...(b.done ? { done: true } : {}) })
        else finish(w, id, total, b.client, b.write, b.tries, b.hold, b.done)
        s.freeAt = b.end
        s.busy = null
      }
      if (!s.busy && s.queue.length) {
        const { enq, acc, client, write, tries, hold, done } = s.queue.shift()!
        const start = Math.max(s.freeAt, enq)
        s.busy = { enq, start, acc, client, write, tries, hold, ...(done ? { done } : {}), end: start + s.service }
      } else break
    }
    if (s.busy) busyFor += worked(s.busy.start, s.busy.end)
    s.util += (Math.min(1, busyFor / STEP) - s.util) * Math.min(1, STEP * 2.5)
  },
}

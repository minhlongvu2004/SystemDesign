import type { BlockBehavior } from './index'
import { REQ_PER_DOT, STEP, TIMEOUT_S } from '../constants'
import { IN_COLOR, nextHop, recordDrop, recordServe, retryOrDrop, sendRequest } from '../ops'
import type { ServerState } from '../types'

/**
 * A server (or database): one worker, a first-in-first-out queue, and a time-based queue limit.
 * With a next hop (spec.to) it passes finished requests on instead of replying.
 */
export const server: BlockBehavior = {
  create: spec => {
    const capacity = spec.capacity ?? 1000
    return {
      kind: 'server', capacity,
      service: REQ_PER_DOT / capacity,
      qmax: Math.round((TIMEOUT_S * capacity) / REQ_PER_DOT),
      queue: [], busy: null, freeAt: 0, inflight: 0, util: 0, bootAt: 0,
      alive: true, killedAt: null, detected: false, lastDrop: -9, lastServe: -9,
    }
  },

  receive: (w, id, dot) => {
    const s = w.nodes[id] as ServerState
    // a balancer counted this dot as on its way here
    if (dot.source && (w.specs[dot.source].kind === 'balancer' || w.specs[dot.source].kind === 'queue')) s.inflight = Math.max(0, s.inflight - 1)
    const client = dot.client ?? 'shopper'
    if (!s.alive || s.queue.length >= s.qmax) return retryOrDrop(w, dot.to, id, dot)
    s.queue.push({ enq: w.now, acc: dot.acc ?? 0, client, write: dot.write === true, tries: dot.tries ?? 0 })
  },

  step: (w, id) => {
    const s = w.nodes[id] as ServerState
    if (!s.alive) return
    for (let g = 0; g < 40; g++) {
      if (s.busy && w.now >= s.busy.end) {
        const total = s.busy.acc + w.now - s.busy.enq
        const wt = w.specs[id].writeTo
        const next = s.busy.write && wt && w.specs[wt] ? wt : nextHop(w, id)
        const timeout = w.topology.nodes.find(n => n.kind === 'shoppers')?.timeoutS
        if (next && w.specs[next]) { sendRequest(w, id, next, w.specs[id].color ?? IN_COLOR, 0, total, s.busy.client, s.busy.write, s.busy.tries); s.lastServe = w.now }
        else if (w.specs[id].to?.length) recordDrop(w, w.pos[id], id, s.busy.client) // everything after it is down
        else if (timeout != null && s.busy.client === 'shopper' && total > timeout) retryOrDrop(w, w.pos[id], id, { ...s.busy, acc: total }) // the shopper gave up: wasted work
        else recordServe(w, id, total, s.busy.client)
        s.freeAt = s.busy.end
        s.busy = null
      }
      if (!s.busy && s.queue.length) {
        const { enq, acc, client, write, tries } = s.queue.shift()!
        s.busy = { enq, acc, client, write, tries, end: Math.max(s.freeAt, enq) + s.service }
      } else break
    }
    s.util += ((s.busy ? 1 : 0) - s.util) * Math.min(1, STEP * 2.5)
  },
}

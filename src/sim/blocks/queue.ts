import type { BlockBehavior } from './index'
import { CACHE_S } from '../constants'
import { recordDrop, recordServe, sendRequest } from '../ops'
import type { QueueState, ServerState, World } from '../types'

/** The least-loaded worker that still has room in its own short waiting line (jobs on their way included). */
function freeWorker(w: World, ids: string[]): string | null {
  let best: string | null = null, bestLoad = Infinity
  for (const id of ids) {
    const s = w.nodes[id] as ServerState
    if (!s || s.kind !== 'server' || !s.alive) continue
    const load = s.queue.length + (s.busy ? 1 : 0) + s.inflight
    if (load < s.qmax && load < bestLoad) { best = id; bestLoad = load }
  }
  return best
}

/**
 * A message queue: accepts each request at once (the shopper gets a quick "received"), keeps it as a job,
 * and hands jobs to free workers in order. A full queue turns requests away; a job left waiting longer than
 * maxWait is thrown away. Both count as failures for the shopper.
 */
export const queue: BlockBehavior = {
  create: spec => ({ kind: 'queue', capacity: spec.capacity ?? 100, maxWait: spec.maxWait ?? 4, jobs: [], lastDrop: -9 }),
  receive: (w, id, dot) => {
    const q = w.nodes[id] as QueueState
    if (q.jobs.length >= q.capacity) {
      q.lastDrop = w.now
      return recordDrop(w, dot.to)
    }
    q.jobs.push({ enq: w.now })
    recordServe(w, id, (dot.acc ?? 0) + CACHE_S, dot.client, dot.write)
  },
  step: (w, id) => {
    const q = w.nodes[id] as QueueState
    while (q.jobs.length && w.now - q.jobs[0].enq > q.maxWait) {
      q.jobs.shift()
      q.lastDrop = w.now
      recordDrop(w, w.pos[id], undefined, 'job')
      w.counters.dropped++
      w.events.push({ t: w.now, type: 'drop' })
    }
    const ids = w.specs[id].to ?? []
    for (let g = 0; g < 20 && q.jobs.length; g++) {
      const target = freeWorker(w, ids)
      if (!target) break
      q.jobs.shift()
      ;(w.nodes[target] as ServerState).inflight++
      sendRequest(w, id, target, w.specs[target].color ?? '#10b981', 0, 0, 'job')
    }
  },
}

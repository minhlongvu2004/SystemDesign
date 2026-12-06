import type { BlockBehavior } from './index'
import { recordServe } from '../ops'

/** Temporary stub (Task 2): serves every arrival instantly. Replaced in Task 3. */
export const server: BlockBehavior = {
  create: spec => ({
    kind: 'server', capacity: spec.capacity ?? 1000, service: 0, qmax: 0, queue: [], busy: null, freeAt: 0,
    inflight: 0, util: 0, alive: true, killedAt: null, detected: false, lastDrop: -9, lastServe: -9,
  }),
  receive: (w, id) => recordServe(w, id, 0),
}

import type { BlockBehavior } from './index'
import { CACHE_S } from '../constants'
import { IN_COLOR, nextHop, recordDrop, recordServe, sendRequest } from '../ops'
import type { CacheState } from '../types'

/**
 * A cache: fast memory in front of a slow part. A share of requests equal to its hit rate is answered at once (hits);
 * the rest continue to the next part (misses). Hits are spread evenly, not random, so grading stays exact.
 */
export const cache: BlockBehavior = {
  create: spec => ({ kind: 'cache', hitRate: spec.hitRate ?? 0, credit: 0, hits: 0, total: 0, lastHit: -9 }),
  receive: (w, id, dot) => {
    const c = w.nodes[id] as CacheState
    const acc = (dot.acc ?? 0) + CACHE_S
    c.total++
    c.credit += c.hitRate
    if (c.credit >= 1 - 1e-9) {
      c.credit -= 1
      c.hits++
      c.lastHit = w.now
      return recordServe(w, id, acc, dot.client)
    }
    const next = nextHop(w, id)
    if (!next || !w.specs[next]) return recordDrop(w, dot.to, undefined, dot.client)
    sendRequest(w, id, next, IN_COLOR, 0, acc, dot.client, dot.write, dot.tries)
  },
}

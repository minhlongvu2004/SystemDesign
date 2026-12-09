import type { BlockBehavior } from './index'
import { CACHE_S } from '../constants'
import { IN_COLOR, nextHop, recordDrop, recordServe, sendRequest } from '../ops'
import type { CacheState, NodeId, World } from '../types'

/** The share of requests answered from the cache right now: its hit rate, minus items lost to a 'flush' that haven't come back yet. */
export function hitRateNow(w: World, id: NodeId): number {
  const c = w.nodes[id] as CacheState
  if (!c.cold) return c.hitRate
  const k = c.cold, dt = w.now - k.at
  const lost = dt < k.holdS ? k.share : k.share * (1 - (dt - k.holdS) / k.refillS)
  if (lost <= 0) { c.cold = null; return c.hitRate }
  return Math.max(0, c.hitRate - lost * (w.specs[id].coalesce ? 1 - k.dup : 1))
}

/**
 * A cache: fast memory in front of a slow part. A share of requests equal to its hit rate is answered at once (hits);
 * the rest continue to the next part (misses). Hits are spread evenly, not random, so grading stays exact.
 */
export const cache: BlockBehavior = {
  create: spec => ({ kind: 'cache', hitRate: spec.hitRate ?? 0, cold: null, credit: 0, hits: 0, total: 0, lastHit: -9 }),
  receive: (w, id, dot) => {
    const c = w.nodes[id] as CacheState
    const acc = (dot.acc ?? 0) + CACHE_S
    c.total++
    c.credit += c.cold ? hitRateNow(w, id) : c.hitRate
    if (c.credit >= 1 - 1e-9) {
      c.credit -= 1
      c.hits++
      c.lastHit = w.now
      return recordServe(w, id, acc, dot.client, dot.write)
    }
    const next = nextHop(w, id)
    if (!next || !w.specs[next]) return recordDrop(w, dot.to, undefined, dot.client, dot.write)
    sendRequest(w, id, next, IN_COLOR, 0, acc, dot.client, dot.write, dot.tries, undefined, dot.done)
  },
}

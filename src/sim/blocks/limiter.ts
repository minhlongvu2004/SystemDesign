import type { BlockBehavior } from './index'
import { IN_COLOR, nextHop, recordBlockedBot, recordDrop, sendRequest } from '../ops'
import type { LimiterState } from '../types'

/**
 * A rate limiter: each client may send at most `limit` requests per second; the rest are turned away.
 * Passing requests are spread evenly (pass credit), so grading stays exact.
 * A blocked real shopper is a failure; a blocked bot is the limiter doing its job.
 */
export const limiter: BlockBehavior = {
  create: spec => ({ kind: 'limiter', limit: spec.limit ?? Infinity, credit: { shopper: 0, bot: 0 }, blocked: 0, lastBlock: -9 }),
  receive: (w, id, dot) => {
    const l = w.nodes[id] as LimiterState
    const client = dot.client === 'bot' ? 'bot' : 'shopper'
    const perClient = client === 'bot' ? w.botTraffic / w.botClients : w.shopperPerClient
    l.credit[client] += perClient > 0 ? Math.min(1, l.limit / perClient) : 1
    const next = nextHop(w, id)
    if (l.credit[client] >= 1 - 1e-9 && next && w.specs[next]) {
      l.credit[client] -= 1
      return sendRequest(w, id, next, client === 'bot' ? dot.color : IN_COLOR, 0, dot.acc ?? 0, client)
    }
    l.blocked++
    l.lastBlock = w.now
    if (client === 'bot') recordBlockedBot(w, dot.to)
    else recordDrop(w, dot.to)
  },
}

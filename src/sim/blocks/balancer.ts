import type { BlockBehavior } from './index'
import { recordDrop, sendRequest, serverOn } from '../ops'
import { STEP } from '../constants'
import { HEALTH_DETECT_S } from '../constants'
import type { BalancerState, NodeId, ServerState, World } from '../types'

/** A balancer with ejectSlow has noticed this server's answers are being held back, and skips it. */
export function ejected(w: World, balancerId: NodeId, id: NodeId): boolean {
  const s = w.nodes[id]
  return !!w.specs[balancerId]?.ejectSlow && s?.kind === 'server' && s.lag > 0 && w.now - s.lagAt > HEALTH_DETECT_S
}

/** Work waiting at (or heading to) a server, in seconds. */
function load(s: ServerState): number {
  return (s.queue.length + (s.busy ? 1 : 0) + s.inflight) * s.service
}

/** Choose the server for the next request, skipping servers known to be dead. */
export function pickTarget(w: World, balancerId: NodeId): NodeId | null {
  const lb = w.nodes[balancerId] as BalancerState
  const spec = w.specs[balancerId]
  const ids = (spec.to ?? []).filter(id => {
    const s = w.nodes[id]
    return s && s.kind === 'server' && !s.detected && serverOn(w, id) && !ejected(w, balancerId, id)
  })
  if (spec.rule === 'key') {
    // each target owns a fixed slice of the data: pick by share, never re-route
    const to = spec.to ?? [], shares = spec.shares ?? to.map(() => 1 / to.length)
    let best = 0
    for (let i = 0; i < to.length; i++) { lb.credit[i] = (lb.credit[i] ?? 0) + shares[i]; if (lb.credit[i] > lb.credit[best]) best = i }
    lb.credit[best] -= shares.reduce((a, b) => a + b, 0)
    return ids.includes(to[best]) ? to[best] : null
  }
  if (!ids.length) return null
  if (spec.rule === 'random') return ids[Math.floor(w.rng.next() * ids.length)]
  if (spec.rule === 'least') {
    let best = ids[0]
    for (const id of ids) if (load(w.nodes[id] as ServerState) < load(w.nodes[best] as ServerState)) best = id
    return best
  }
  return ids[lb.rr++ % ids.length]
}

/** A load balancer: passes each request on to one server. */
export const balancer: BlockBehavior = {
  create: () => ({ kind: 'balancer', rr: 0, credit: [], nextScale: 0, work: 0, alive: true, killedAt: null, detected: false }),
  receive: (w, id, dot) => {
    if (!(w.nodes[id] as BalancerState).alive) return recordDrop(w, dot.to, undefined, dot.client, dot.write)
    const target = pickTarget(w, id)
    if (!target) return recordDrop(w, dot.to, undefined, dot.client, dot.write)
    ;(w.nodes[target] as ServerState).inflight++
    sendRequest(w, id, target, w.specs[target].color ?? '#64748b', 0, dot.acc ?? 0, dot.client, dot.write, dot.tries, undefined, dot.done)
  },
  step: (w, id) => {
    const a = w.specs[id].autoscale, lb = w.nodes[id] as BalancerState
    if (!a) return
    const ids = (w.specs[id].to ?? []).filter(sid => w.nodes[sid]?.kind === 'server')
    const servers = ids.map(sid => w.nodes[sid] as ServerState)
    const now = ids.reduce((t, sid, i) => t + (serverOn(w, sid) ? servers[i].util : 0), 0)
    lb.work += (now - lb.work) * (STEP / 2)
    ids.forEach((sid, i) => { if (i >= a.min && serverOn(w, sid)) w.spareSec += STEP })
    if (w.now < lb.nextScale) return
    lb.nextScale = w.now + 0.5
    const want = Math.min(servers.length, Math.max(a.min, Math.ceil(lb.work / a.target - 1e-9)))
    let live = servers.filter(s => s.bootAt != null).length
    for (const s of servers) if (live < want && s.bootAt == null) { s.bootAt = w.now + a.bootS; live++ }
  },
}

import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld, liveStats } from '../../src/sim/world'
import type { CacheState, ServerState, Topology } from '../../src/sim/types'

/** shoppers → web server → (cache) → database */
function shop(hitRate: number | null, dbCap = 500): Topology {
  const nodes: Topology['nodes'] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
    { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 3000, color: '#3b82f6', to: [hitRate == null ? 'db' : 'cache'] },
    { id: 'db', kind: 'database', col: 3, label: 'Database', capacity: dbCap, color: '#8b5cf6' },
  ]
  if (hitRate != null) nodes.splice(2, 0, { id: 'cache', kind: 'cache', col: 2, label: 'Cache', hitRate, to: ['db'] })
  return { colX: [75, 245, 445, 625], nodes }
}
const run = (t: Topology, traffic: number, secs = 10, seed = 1) => {
  const w = createWorld(t, seed)
  setTraffic(w, traffic)
  for (let i = 0; i < secs * 60; i++) stepWorld(w)
  return w
}

describe('requests passing through several parts', () => {
  it('a server with a next hop forwards finished requests, and the reply time adds up both hops', () => {
    const w = run(shop(null), 100)
    expect(w.counters.served).toBeGreaterThan(10)
    const ms = liveStats(w).ms!
    // 40 network + 12 web + 12 database: reply time no longer depends on a part's size (WORK_S per hop)
    expect(ms).toBeGreaterThan(58)
    expect(ms).toBeLessThan(72)
  })
  it('a server that passes requests on does not look idle', () => {
    const w = run(shop(null), 300)
    expect(w.now - (w.nodes.web as ServerState).lastServe).toBeLessThan(0.5)
  })
  it('a database overloads like a server', () => {
    const w = run(shop(null), 900)
    expect(liveStats(w).dropPct).toBeGreaterThan(0.25)
  })
  it('a cache answers exactly its hit rate of requests and forwards the rest', () => {
    const w = run(shop(0.75), 400)
    const c = w.nodes.cache as CacheState
    expect(c.total).toBeGreaterThan(50)
    expect(Math.abs(c.hits / c.total - 0.75)).toBeLessThan(0.02)
  })
  it('cache hits reply much faster than database trips', () => {
    expect(liveStats(run(shop(1), 100)).ms!).toBeLessThan(75)
  })
  it('a big enough cache keeps an overloaded database healthy', () => {
    expect(liveStats(run(shop(null), 1500)).dropPct).toBeGreaterThan(0.4)
    expect(liveStats(run(shop(0.9), 1500)).dropPct).toBe(0)
  })
})

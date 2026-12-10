import { describe, it, expect } from 'vitest'
import { drawWorld } from '../../src/render/drawWorld'
import { drawChart } from '../../src/render/drawChart'
import { createWorld, stepWorld, setTraffic, killNode } from '../../src/sim/world'
import { balanced, direct, server } from '../sim/helpers'

function ctx2d() {
  const c = document.createElement('canvas')
  return c.getContext('2d')!
}
function texts(ctx: CanvasRenderingContext2D): string[] {
  // vitest-canvas-mock records every call
  return (ctx as unknown as { __getEvents(): { type: string; props: { text?: string } }[] })
    .__getEvents().filter(e => e.type === 'fillText').map(e => e.props.text ?? '')
}

describe('drawWorld', () => {
  const world = () => {
    const w = createWorld(balanced('rr', server('a', 1000, 'Server A'), server('b', 1000, 'Server B'), server('c', 1000, 'Server C'), server('d', 1000, 'Server D')), 1)
    setTraffic(w, 3000)
    for (let i = 0; i < 180; i++) stepWorld(w)
    return w
  }
  it('draws a running world without throwing', () => {
    expect(() => drawWorld(ctx2d(), world(), { mood: 0, reducedMotion: false })).not.toThrow()
  })
  it('labels the shoppers, the servers and the mood', () => {
    const ctx = ctx2d()
    drawWorld(ctx, world(), { mood: 2, reducedMotion: true })
    const t = texts(ctx)
    expect(t).toContain('Shoppers')
    expect(t).toContain('Server A')
    expect(t).toContain('angry!')
  })
})

describe('drawChart', () => {
  it('draws samples and boundaries without throwing', () => {
    const samples = Array.from({ length: 50 }, (_, i) => ({ traffic: i * 60, served: i * 50, dropped: i * 10 }))
    expect(() => drawChart(ctx2d(), samples, [0, 25], 760, 120)).not.toThrow()
  })
})

describe('drawWorld with a cache and a database', () => {
  it('labels the cache with its hit rate and the database with its load', () => {
    const w = createWorld({
      colX: [75, 245, 445, 625],
      nodes: [
        { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
        { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 3000, color: '#3b82f6', to: ['cache'] },
        { id: 'cache', kind: 'cache', col: 2, label: 'Cache', hitRate: 0.75, to: ['db'] },
        { id: 'db', kind: 'database', col: 3, label: 'Database', capacity: 500, color: '#8b5cf6' },
      ],
    }, 1)
    setTraffic(w, 800)
    for (let i = 0; i < 240; i++) stepWorld(w)
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    const t = texts(ctx)
    expect(t).toContain('Cache')
    expect(t.some(s => /75% hits/.test(s))).toBe(true)
    expect(t).toContain('Database')
    expect(t.some(s => /^busy \d+%$/.test(s))).toBe(true)
  })
})

describe('drawWorld with a bot and a rate limiter', () => {
  it('labels the bot with its traffic and the limiter with its limit', async () => {
    const { createShownWorld } = await import('../../src/sim/world')
    const w = createShownWorld({
      colX: [90, 330, 600],
      nodes: [
        { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['rl'], y: 130 },
        { id: 'bot', kind: 'bots', col: 0, label: 'Bot', to: ['rl'], rate: 1500, clients: 1, y: 300 },
        { id: 'rl', kind: 'limiter', col: 1, label: 'Rate limiter', limit: 10, to: ['srv'] },
        { id: 'srv', kind: 'server', col: 2, label: 'Servers', capacity: 2000, color: '#3b82f6' },
      ],
    }, 1)
    setTraffic(w, 500)
    for (let i = 0; i < 240; i++) stepWorld(w)
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    const t = texts(ctx)
    expect(t).toContain('Bot')
    expect(t).toContain('1,500 req/s')
    expect(t).toContain('Rate limiter')
    expect(t.some(s => /10 req\/s each/.test(s))).toBe(true)
  })
})

describe('drawWorld with a dead load balancer and a standby', () => {
  it('marks the dead balancer down and shows the standby taking over', async () => {
    const { killNode } = await import('../../src/sim/world')
    const w = createWorld({
      colX: [80, 320, 620],
      nodes: [
        { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb', 'lb2'] },
        { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: 'rr', to: ['a'] },
        { id: 'lb2', kind: 'balancer', col: 1, label: 'Standby', rule: 'rr', to: ['a'] },
        server('a', 1000, 'Server A'),
      ],
    }, 1)
    setTraffic(w, 500)
    for (let i = 0; i < 60; i++) stepWorld(w)
    killNode(w, 'lb')
    for (let i = 0; i < 180; i++) stepWorld(w)
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    const t = texts(ctx)
    expect(t).toContain('✖ down')
    expect(t).toContain('standby · active')
  })
})

describe('drawWorld with a message queue', () => {
  it('labels the queue with how many jobs wait', () => {
    const w = createWorld({
      colX: [70, 220, 420, 630],
      nodes: [
        { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
        { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 5000, color: '#3b82f6', to: ['q'] },
        { id: 'q', kind: 'queue', col: 2, label: 'Order queue', capacity: 200, maxWait: 4, to: ['w0'] },
        { id: 'w0', kind: 'server', col: 3, label: 'Worker A', capacity: 600, color: '#10b981' },
      ],
    }, 1)
    setTraffic(w, 2000)
    for (let i = 0; i < 180; i++) stepWorld(w)
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    const t = texts(ctx)
    expect(t).toContain('Order queue')
    expect(t.some(s => /^[\d,]+ waiting$/.test(s))).toBe(true)
  })
})

describe('drawWorld with a far-away part', () => {
  it('labels the link with how far away it is', () => {
    const w = createWorld({ colX: [90, 330, 600], nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['o'] },
      { id: 'o', kind: 'server', col: 2, label: 'Origin', capacity: 2000, color: '#3b82f6', netMs: 250 },
    ] }, 1)
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    expect(texts(ctx)).toContain('🌍 +250 ms')
  })
})

describe('drawWorld with a separate path for writes', () => {
  it('draws and labels the writes link, and the primary is not marked unrouted', () => {
    const w = createWorld({ colX: [70, 230, 430, 640], nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'], writeShare: 0.1 },
      { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 5000, color: '#3b82f6', to: ['lb'], writeTo: 'db' },
      { id: 'lb', kind: 'balancer', col: 2, label: 'Read balancer', rule: 'least', to: ['r0'] },
      { id: 'db', kind: 'database', col: 3, label: 'Primary', capacity: 1000, color: '#8b5cf6' },
      { id: 'r0', kind: 'database', col: 3, label: 'Replica 1', capacity: 800, color: '#a78bfa' },
    ] }, 1)
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    const t = texts(ctx)
    expect(t).toContain('writes')
    expect(t).not.toContain('no route here')
  })
})

describe('drawWorld with a router', () => {
  it('names a by-key balancer a router', () => {
    const w = createWorld({ colX: [90, 330, 600], nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['r'] },
      { id: 'r', kind: 'balancer', col: 1, label: 'Router', rule: 'key', shares: [0.5, 0.5], to: ['a', 'b'] },
      { id: 'a', kind: 'database', col: 2, label: 'Shard 1', capacity: 1000, color: '#8b5cf6' },
      { id: 'b', kind: 'database', col: 2, label: 'Shard 2', capacity: 1000, color: '#8b5cf6' },
    ] }, 1)
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    expect(texts(ctx)).toContain('Router')
    expect(texts(ctx)).toContain('by key')
  })
})

describe('drawWorld with autoscaling', () => {
  it('shows spare servers as off, and a booting one as starting', () => {
    const w = createWorld({ colX: [90, 330, 600], nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb'] },
      { id: 'lb', kind: 'balancer', col: 1, label: 'LB', rule: 'least', to: ['a', 'b', 'c'], autoscale: { min: 1, target: 0.6, bootS: 3 } },
      ...['a', 'b', 'c'].map(id => ({ id, kind: 'server' as const, col: 2, label: id, capacity: 1000, color: '#3b82f6' })),
    ] }, 1)
    ;(w.nodes.b as { bootAt: number | null }).bootAt = 2
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    const t = texts(ctx)
    expect(t).toContain('off · spare')
    expect(t).toContain('starting… 2s')
    expect(t).toContain('least busy · autoscaling')
  })
})

describe('drawWorld with retries', () => {
  it('draws a request that will be retried in amber, and labels retries waiting', () => {
    const w = createWorld({ colX: [100, 420], nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['s'], retry: { max: 3, delayS: 0.5, backoff: true, jitter: true } },
      { id: 's', kind: 'server', col: 1, label: 'Server', capacity: 2000, color: '#3b82f6' },
    ] }, 1)
    w.falling.push({ x: 100, y: 100, vx: 0, vy: 0, life: 1, retry: true })
    w.retries.push({ at: 1, tries: 1, acc: 0, write: false }, { at: 1, tries: 1, acc: 0, write: false })
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    const fills = (ctx as unknown as { __getEvents(): { type: string; props: { value?: string } }[] }).__getEvents().filter(e => e.type === 'fillStyle').map(e => e.props.value)
    expect(fills).toContain('#f59e0b')
    expect(texts(ctx)).toContain('↻ 2 retrying')
  })
})

describe('drawWorld: circuit breaker', () => {
  const lessonWorld = async (step: number, seconds: number) => {
    const { circuitBreakers } = await import('../../src/lessons/circuit-breakers')
    const st = circuitBreakers.learn[step]
    const w = createWorld(st.topology, 1, st.events)
    setTraffic(w, st.traffic)
    for (let i = 0; i < 60 * seconds; i++) stepWorld(w)
    return w
  }
  it('says the breaker is open, not that the web server is out of slots, while payments fail fast', async () => {
    const ctx = ctx2d()
    drawWorld(ctx, await lessonWorld(3, 5), { mood: 1, reducedMotion: true })
    const t = texts(ctx)
    expect(t).toContain('⚡ breaker open')
    expect(t).not.toContain('out of slots!')
  })
  it('says out of slots when a full pool really turns requests away', async () => {
    const ctx = ctx2d()
    drawWorld(ctx, await lessonWorld(1, 6), { mood: 2, reducedMotion: true })
    expect(texts(ctx)).toContain('out of slots!')
  })
})

describe('drawWorld with zones and regions', () => {
  const zoned = () => {
    const t = direct(server('main', 2000, 'Main'), server('standby', 2000, 'Standby'))
    t.nodes[0].to = ['main', 'standby']
    t.areas = [
      { id: 'city', label: 'Your city', tone: 'city', around: ['zA', 'zB'] },
      { id: 'zA', label: 'Zone A', tone: 'zoneA', around: ['main'], darkWhen: 'main' },
      { id: 'zB', label: 'Zone B', tone: 'zoneB', around: ['standby'] },
      { id: 'zC', label: 'Zone C', tone: 'zoneC', rect: { x: 300, y: 20, w: 200, h: 60 }, note: 'empty' },
    ]
    return t
  }
  it('labels each zone and the region around them', () => {
    const w = createWorld(zoned(), 1)
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    const t = texts(ctx)
    expect(t).toEqual(expect.arrayContaining(['YOUR CITY', 'ZONE A', 'ZONE B', 'ZONE C · empty']))
    expect(t.some(s => /power cut/.test(s))).toBe(false)
  })
  it('shows a power cut on the zone whose server died', () => {
    const w = createWorld(zoned(), 1)
    killNode(w, 'main')
    const ctx = ctx2d()
    drawWorld(ctx, w, { mood: 0, reducedMotion: false })
    expect(texts(ctx)).toContain('ZONE A · ⚡ power cut')
  })
})
